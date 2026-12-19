import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useNow } from '@/hooks/useNow'
import { useWallClock } from '@/hooks/useWallClock'
import { usePersistentState } from '@/hooks/usePersistentState'
import { defaultRng } from '@/lib/random'
import { preparePuzzle } from '../puzzle'
import type { PuzzlePool } from '../puzzlePool'
import type { PuzzleOutcome } from '../usePuzzleRunner'
import {
  buildStormRun,
  initialStormState,
  remainingMs,
  stormReducer,
  summarizeStorm,
  type StormSummary,
} from './model'
import { STORM_HISTORY_LIMIT, stormRecords, stormRunsStore, type StormRecords } from './persistence'

/** Pause after a puzzle before the next loads: long enough to see a mistake, short after a solve. */
const ADVANCE_AFTER_SOLVE_MS = 150
const ADVANCE_AFTER_MISS_MS = 500
const CLOCK_INTERVAL_MS = 100

const clock = () => performance.now()

export interface FinishedStorm {
  summary: StormSummary
  /** Records as they stood before this run, to tell whether it set a new one. */
  previous: StormRecords
}

/** One Puzzle Storm run; remount for another. */
export function useStorm(pool: PuzzlePool) {
  const [state, dispatch] = useReducer(stormReducer, pool, (source: PuzzlePool) =>
    initialStormState(buildStormRun(source.puzzles, defaultRng)),
  )
  const [runs] = usePersistentState(stormRunsStore)
  const [finished, setFinished] = useState<FinishedStorm | null>(null)
  const saved = useRef(false)
  const now = useNow(state.phase === 'playing', CLOCK_INTERVAL_MS, clock)
  const today = useWallClock()

  const current = state.run[state.index]
  const line = useMemo(() => {
    const puzzle = current && pool.byId.get(current.id)
    return puzzle ? preparePuzzle(puzzle) : null
  }, [current, pool])

  const onStart = useCallback((at: number) => dispatch({ type: 'puzzle-started', at }), [])
  const onCorrectMove = useCallback(() => dispatch({ type: 'correct-move', at: clock() }), [])
  const onFinish = useCallback(
    ({ solved }: PuzzleOutcome) => dispatch({ type: 'puzzle-finished', at: clock(), solved }),
    [],
  )
  const end = useCallback(() => dispatch({ type: 'end', at: clock() }), [])

  useEffect(() => {
    if (!state.advancing || state.phase !== 'playing') return
    const solved = state.results.at(-1)?.solved ?? true
    const id = window.setTimeout(
      () => dispatch({ type: 'advance', at: clock() }),
      solved ? ADVANCE_AFTER_SOLVE_MS : ADVANCE_AFTER_MISS_MS,
    )
    return () => window.clearTimeout(id)
  }, [state.advancing, state.phase, state.results])

  // The interval only re-renders; the reducer decides when time is up.
  useEffect(() => {
    if (state.phase === 'playing' && state.deadline !== null && now >= state.deadline) {
      dispatch({ type: 'tick', at: now })
    }
  }, [now, state.phase, state.deadline])

  // Save the run once, when it ends with at least one puzzle attempted.
  useEffect(() => {
    if (state.phase !== 'over' || saved.current) return
    saved.current = true
    const summary = summarizeStorm(state)
    const previous = stormRecords(stormRunsStore.get(), Date.now())
    setFinished({ summary, previous })
    if (state.results.length === 0) return
    stormRunsStore.set((list) =>
      [
        {
          at: Date.now(),
          score: summary.score,
          moves: summary.moves,
          errors: summary.errors,
          bestCombo: summary.bestCombo,
          durationMs: Math.round(summary.durationMs),
          highest: summary.highest,
          missed: state.results.filter((result) => !result.solved).map((result) => result.puzzleId),
        },
        ...list,
      ].slice(0, STORM_HISTORY_LIMIT),
    )
  }, [state])

  return {
    state,
    line,
    remaining: remainingMs(state, now),
    now,
    records: stormRecords(runs, today),
    finished,
    onStart,
    onCorrectMove,
    onFinish,
    end,
  }
}
