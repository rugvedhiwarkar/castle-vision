import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAnalysisOpen } from '@/features/analysis/openState'
import { focusKind, isNextKey } from '@/hooks/nextKey'
import { useHotkeys } from '@/hooks/useHotkeys'
import { usePersistentState } from '@/hooks/usePersistentState'
import { defaultRng } from '@/lib/random'
import { usePreferences } from '@/preferences/usePreferences'
import { preparePuzzle, type Puzzle } from '../puzzle'
import type { PuzzlePool } from '../puzzlePool'
import type { ThemeQuery } from '../themeQuery'
import type { PuzzleOutcome } from '../usePuzzleRunner'
import { ratePuzzleAttempt } from './glicko'
import { HISTORY_LIMIT, trainerProgressStore, trainerSettingsStore, type Round } from './persistence'
import { difficultyOffset, pickPuzzle } from './selection'

const AUTO_ADVANCE_MS = 900

export interface FinishedRound extends Round {
  /** Rating change from this puzzle. */
  delta: number
  /** A hint or the solution was used, so the puzzle was rated as a miss. */
  assisted: boolean
}

/** Chooses the next puzzle from the stored settings and progress (read fresh, not from render). */
function nextPuzzle(pool: PuzzlePool, { themes, match }: ThemeQuery): Puzzle | null {
  const { difficulty, playAs } = trainerSettingsStore.get()
  const { glicko, history } = trainerProgressStore.get()
  return pickPuzzle(pool.puzzles, {
    themes,
    match,
    playAs,
    target: Math.round(glicko.rating + difficultyOffset(difficulty)),
    played: new Set(history.map((round) => round.puzzleId)),
    rng: defaultRng,
  })
}

/**
 * An endless stream of puzzles, as on Lichess: the healthy mix, or the themes in `query`.
 * Each puzzle is picked near the player's rating (shifted by the difficulty), and each
 * first attempt is a rated game that updates a Glicko-2 rating. Remount for a new query.
 */
export function useTrainer(pool: PuzzlePool, query: ThemeQuery) {
  const [settings, setSettings] = usePersistentState(trainerSettingsStore)
  const [progress] = usePersistentState(trainerProgressStore)
  const { autoAdvance } = usePreferences().preferences
  const analysing = useAnalysisOpen()
  const [puzzle, setPuzzle] = useState<Puzzle | null>(() => nextPuzzle(pool, query))
  const [finished, setFinished] = useState<FinishedRound | null>(null)
  /** Whether the player has moved in the current puzzle; it then counts and can't be swapped. */
  const [attempted, setAttempted] = useState(false)
  /** Rounds played since the page opened, oldest first. */
  const [session, setSession] = useState<FinishedRound[]>([])

  const line = useMemo(() => (puzzle ? preparePuzzle(puzzle) : null), [puzzle])

  const onCorrectMove = useCallback(() => setAttempted(true), [])

  const onFinish = useCallback(
    (outcome: PuzzleOutcome) => {
      if (!puzzle) return
      setAttempted(true)
      const before = trainerProgressStore.get().glicko
      const after = ratePuzzleAttempt(before, puzzle.rating, outcome.solved)
      const round: FinishedRound = {
        puzzleId: puzzle.id,
        at: Date.now(),
        solved: outcome.solved,
        puzzleRating: puzzle.rating,
        rating: after.rating,
        ms: Math.max(0, Math.round(outcome.ms)),
        delta: after.rating - before.rating,
        assisted: outcome.assisted,
      }
      const { delta: _delta, assisted: _assisted, ...stored } = round
      trainerProgressStore.set((current) => ({
        glicko: after,
        history: [stored, ...current.history].slice(0, HISTORY_LIMIT),
      }))
      setFinished(round)
      setSession((rounds) => [...rounds, round])
    },
    [puzzle],
  )

  const next = useCallback(() => {
    setFinished(null)
    setAttempted(false)
    setPuzzle(nextPuzzle(pool, query))
  }, [pool, query])

  /**
   * Changes difficulty or side. An untouched puzzle is swapped at once so the change is
   * visible; one already attempted is rated as it stands, and the change applies next.
   */
  const updateSettings = useCallback(
    (patch: Partial<Pick<typeof settings, 'difficulty' | 'playAs'>>) => {
      setSettings((current) => ({ ...current, ...patch }))
      if (!attempted) setPuzzle(nextPuzzle(pool, query))
    },
    [attempted, pool, query, setSettings],
  )

  useEffect(() => {
    // Never move on while the player is analysing the puzzle they just solved.
    if (!finished?.solved || !autoAdvance || analysing) return
    const id = window.setTimeout(next, AUTO_ADVANCE_MS)
    return () => window.clearTimeout(id)
  }, [finished, autoAdvance, next, analysing])

  useHotkeys((event) => {
    if (!isNextKey(event.key, focusKind(event.target))) return
    event.preventDefault()
    next()
  }, finished !== null)

  return {
    settings,
    glicko: progress.glicko,
    played: progress.history.length,
    puzzle,
    line,
    finished,
    attempted,
    session,
    /** Whether the player must press Next (after a miss, or a solve without auto-advance). */
    awaitingNext: finished !== null && (!finished.solved || !autoAdvance),
    onCorrectMove,
    onFinish,
    next,
    updateSettings,
  }
}
