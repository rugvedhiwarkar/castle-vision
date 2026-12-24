import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAnalysisOpen } from '@/features/analysis/openState'
import { useOwnPuzzles } from '@/features/games/puzzles/store'
import { useHotkeys } from '@/hooks/useHotkeys'
import { usePersistentState } from '@/hooks/usePersistentState'
import { usePreferences } from '@/preferences/usePreferences'
import { preparePuzzle } from '../puzzle'
import type { PuzzleLookup } from '../puzzleLookup'
import { missedDaily } from '../daily/model'
import { dailyResultsStore } from '../daily/persistence'
import { stormRunsStore } from '../storm/persistence'
import { trainerProgressStore } from '../trainer/persistence'
import type { PuzzleOutcome } from '../usePuzzleRunner'
import { collectMisses, pendingMistakes, type MissSource, type PendingMistake } from './model'
import { mistakeReviewsStore, REVIEW_LIMIT } from './persistence'
import { countUsage } from '@/features/usage/usage'

const AUTO_ADVANCE_MS = 900

/** The puzzles a review covers: missed Lichess puzzles, or those made from the owner's games. */
export type ReviewScope = 'lichess' | 'games'

const inScope = (sources: readonly MissSource[], scope: ReviewScope): boolean =>
  scope === 'games' ? sources.includes('games') : sources.some((source) => source !== 'games')

/**
 * Missed puzzles still to fix, from every source, limited to puzzles that can still be
 * found. Empty while the owner's puzzles are loading (`lookup` is null).
 */
export function usePendingMistakes(lookup: PuzzleLookup | null): PendingMistake[] {
  const [progress] = usePersistentState(trainerProgressStore)
  const [runs] = usePersistentState(stormRunsStore)
  const [daily] = usePersistentState(dailyResultsStore)
  const [reviews] = usePersistentState(mistakeReviewsStore)
  const { records: gamePuzzles } = useOwnPuzzles()
  return useMemo(
    () =>
      lookup
        ? pendingMistakes(
            collectMisses(progress.history, runs, gamePuzzles, missedDaily(daily)),
            reviews,
          ).filter((mistake) => lookup.has(mistake.puzzleId))
        : [],
    [progress.history, runs, gamePuzzles, daily, reviews, lookup],
  )
}

/** A review session: the longest-waiting missed puzzle in `scope`, one after another, unrated. */
export function useMistakeReview(lookup: PuzzleLookup, scope: ReviewScope) {
  const all = usePendingMistakes(lookup)
  const pending = useMemo(() => all.filter((mistake) => inScope(mistake.sources, scope)), [all, scope])
  const { autoAdvance } = usePreferences().preferences
  const analysing = useAnalysisOpen()
  const [currentId, setCurrentId] = useState<string | null>(() => pending[0]?.puzzleId ?? null)
  const [finished, setFinished] = useState<{ solved: boolean; ms: number } | null>(null)
  const [tally, setTally] = useState({ fixed: 0, missed: 0 })
  /** Bumped to replay the same puzzle (the last one left, after a miss) on a fresh board. */
  const [attempt, setAttempt] = useState(0)

  const puzzle = currentId ? lookup.get(currentId) : undefined
  const line = useMemo(() => (puzzle ? preparePuzzle(puzzle) : null), [puzzle])

  const onFinish = useCallback(
    ({ solved, ms }: PuzzleOutcome) => {
      if (!currentId) return
      mistakeReviewsStore.set((list) =>
        [{ puzzleId: currentId, at: Date.now(), solved }, ...list].slice(0, REVIEW_LIMIT),
      )
      if (solved) countUsage('puzzle-solved', '')
      setFinished({ solved, ms })
      setTally((current) =>
        solved ? { ...current, fixed: current.fixed + 1 } : { ...current, missed: current.missed + 1 },
      )
    },
    [currentId],
  )

  const next = useCallback(() => {
    setFinished(null)
    setAttempt((value) => value + 1)
    setCurrentId(pending[0]?.puzzleId ?? null)
  }, [pending])

  useEffect(() => {
    // Never move on while the player is analysing the puzzle they just solved.
    if (!finished?.solved || !autoAdvance || analysing) return
    const id = window.setTimeout(next, AUTO_ADVANCE_MS)
    return () => window.clearTimeout(id)
  }, [finished, autoAdvance, next, analysing])

  useHotkeys((event) => {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') {
      if (event.target instanceof HTMLButtonElement) return
      event.preventDefault()
      next()
    }
  }, finished !== null)

  return {
    puzzle,
    line,
    attempt,
    finished,
    tally,
    /** Puzzles left, the current one included until it is fixed. */
    remaining: pending.length,
    awaitingNext: finished !== null && (!finished.solved || !autoAdvance),
    onFinish,
    next,
  }
}
