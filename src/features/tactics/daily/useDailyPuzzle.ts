import { useCallback, useMemo, useState } from 'react'
import { countUsage } from '@/features/usage/usage'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { addDays } from '@/lib/time'
import { preparePuzzle, type Puzzle } from '../puzzle'
import type { PuzzleOutcome } from '../usePuzzleRunner'
import { dailyStreak, isSolved, marksOf } from './model'
import { dailyResultsStore } from './persistence'
import { dayAt, puzzleFor } from './schedule'

/** Today's puzzle, its result once finished, and the player's streak. */
export function useDailyPuzzle(puzzles: readonly Puzzle[]) {
  const now = useWallClock()
  const today = dayAt(now)
  /** Fixed while the page is open, so midnight never takes a half-solved puzzle away. */
  const [day, setDay] = useState(today)
  const [results] = usePersistentState(dailyResultsStore)
  const puzzle = puzzleFor(puzzles, day)
  const line = useMemo(() => preparePuzzle(puzzle), [puzzle])

  const onFinish = useCallback(
    (outcome: PuzzleOutcome) => {
      const marks = marksOf(outcome, line.solution.length)
      const solved = isSolved({ marks })
      dailyResultsStore.set((all) =>
        // Another tab may have finished it first: a day's first result stands.
        all[day] ? all : { ...all, [day]: { puzzleId: line.id, at: Date.now(), marks } },
      )
      countUsage('daily-finished', solved ? 'solved' : 'shown')
      if (solved) countUsage('puzzle-solved', '')
    },
    [day, line],
  )

  return {
    day,
    puzzle,
    line,
    result: results[day] ?? null,
    streak: dailyStreak(results, today),
    solvedDays: Object.values(results).filter(isSolved).length,
    /** How long until the next puzzle, or null when it is already waiting. */
    nextIn: day === today ? addDays(now, 1) - now : null,
    toToday: () => setDay(today),
    onFinish,
  }
}
