import { useCallback, useEffect, useMemo, useState } from 'react'
import { focusKind, isNextKey } from '@/hooks/nextKey'
import { useHotkeys } from '@/hooks/useHotkeys'
import { useLatest } from '@/hooks/useLatest'
import { useNow } from '@/hooks/useNow'
import { usePreferences } from '@/preferences/usePreferences'
import { preparePuzzle } from '@/features/tactics/puzzle'
import type { PuzzleLookup } from '@/features/tactics/puzzleLookup'
import type { PuzzleOutcome } from '@/features/tactics/usePuzzleRunner'
import { useAnalysisOpen } from '@/features/analysis/openState'
import {
  currentCycleIndex,
  cycleStats,
  cycleTargetMs,
  nextPuzzleId,
  recordAttempt,
  startNextCycle,
  type WoodpeckerSet,
  isSetComplete,
} from './model'
import { todayProgress } from './schedule'
import { countUsage } from '@/features/usage/usage'

const AUTO_ADVANCE_MS = 700

/** Whether the set's daily goal is already met today. */
const goalMetToday = (set: WoodpeckerSet): boolean =>
  set.schedule !== null && todayProgress(set, set.schedule, Date.now()).met

type UpdateSet = (transform: (set: WoodpeckerSet) => WoodpeckerSet) => void

/**
 * Runs a Woodpecker cycle. The displayed puzzle is decoupled from set progress: an
 * attempt is persisted the moment a puzzle is decided, while the board stays on that
 * puzzle until the player advances (or a solve auto-advances).
 */
export function useWoodpeckerSession(set: WoodpeckerSet, lookup: PuzzleLookup, updateSet: UpdateSet) {
  const setRef = useLatest(set)
  const { autoAdvance } = usePreferences().preferences
  const analysing = useAnalysisOpen()
  const [displayedId, setDisplayedId] = useState<string | null>(() => nextPuzzleId(set))
  const [outcome, setOutcome] = useState<PuzzleOutcome | null>(null)
  const [activeSince, setActiveSince] = useState<number | null>(null)
  /** Paused because today's goal is met; the player may choose to keep going. */
  const [paused, setPaused] = useState(() => goalMetToday(set))
  const [keepGoing, setKeepGoing] = useState(false)

  const cycleIndex = currentCycleIndex(set)
  const cycle = set.cycles[cycleIndex]
  if (!cycle) throw new Error(`Set ${set.id} has no cycles`)
  const stats = cycleStats(set, cycle)
  const targetMs = cycleTargetMs(set, cycleIndex)

  const now = useNow(activeSince !== null)
  const elapsedMs = stats.totalMs + (activeSince === null ? 0 : Math.max(0, now - activeSince))

  const puzzle = displayedId === null ? undefined : lookup.get(displayedId)
  if (displayedId !== null && !puzzle)
    throw new Error(`Puzzle ${displayedId} is missing from the puzzle pool and your games`)
  const line = useMemo(() => (puzzle ? preparePuzzle(puzzle) : null), [puzzle])
  const position = displayedId === null ? null : set.puzzleIds.indexOf(displayedId) + 1

  const onStart = useCallback((at: number) => setActiveSince(at), [])

  const onFinish = useCallback(
    (result: PuzzleOutcome) => {
      setActiveSince(null)
      setOutcome(result)
      updateSet((current) => {
        const next = recordAttempt(current, result, Date.now())
        if (!isSetComplete(current) && isSetComplete(next)) countUsage('woodpecker-set-finished', '')
        return next
      })
      if (result.solved) countUsage('puzzle-solved', '')
    },
    [updateSet],
  )

  const advance = useCallback(() => {
    setOutcome(null)
    setDisplayedId(nextPuzzleId(setRef.current))
    if (!keepGoing && goalMetToday(setRef.current)) setPaused(true)
  }, [setRef, keepGoing])

  const continuePastGoal = useCallback(() => {
    setKeepGoing(true)
    setPaused(false)
  }, [])

  const beginNextCycle = useCallback(() => {
    updateSet((current) => startNextCycle(current, Date.now()))
    setOutcome(null)
    setDisplayedId(setRef.current.puzzleIds[0] ?? null)
  }, [updateSet, setRef])

  useEffect(() => {
    // Never move on while the player is analysing the puzzle they just solved.
    if (!outcome?.solved || !autoAdvance || analysing) return
    const id = window.setTimeout(advance, AUTO_ADVANCE_MS)
    return () => window.clearTimeout(id)
  }, [outcome, advance, autoAdvance, analysing])

  useHotkeys((event) => {
    if (!isNextKey(event.key, focusKind(event.target))) return
    event.preventDefault()
    advance()
  }, outcome !== null)

  return {
    cycleIndex,
    stats,
    targetMs,
    elapsedMs,
    puzzle: puzzle ?? null,
    line,
    position,
    outcome,
    /** Whether the player must press Next (always after a miss; after a solve unless auto-advancing). */
    awaitingNext: outcome !== null && (!outcome.solved || !autoAdvance),
    onStart,
    onFinish,
    advance,
    beginNextCycle,
    /** Today's goal is met and the player has not chosen to continue. */
    paused: paused && displayedId !== null,
    continuePastGoal,
  }
}
