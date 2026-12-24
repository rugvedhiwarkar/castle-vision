import type { MoveMark } from '../puzzle'
import type { PuzzleOutcome } from '../usePuzzleRunner'
import { puzzleNumber, shiftDay, type Day } from './schedule'

/** The Daily Puzzle's result, streak and the text a player shares. */

/** How each of the player's moves went; `shown` is a move the solution gave away. */
export type DailyMark = MoveMark | 'shown'

export interface DailyResult {
  puzzleId: string
  /** When it was finished (epoch ms). */
  at: number
  marks: readonly DailyMark[]
}

export type DailyResults = Readonly<Record<Day, DailyResult>>

/** A finished puzzle's marks: the moves played, and the rest shown if the player gave up. */
export function marksOf(
  outcome: Pick<PuzzleOutcome, 'gaveUp' | 'marks'>,
  solutionLength: number,
): DailyMark[] {
  if (!outcome.gaveUp) return [...outcome.marks]
  const moves = Math.ceil(solutionLength / 2)
  return Array.from({ length: moves }, (_, index) => outcome.marks[index] ?? 'shown')
}

/** Every move found, with or without a hint or a second try. */
export const isSolved = ({ marks }: Pick<DailyResult, 'marks'>): boolean => !marks.includes('shown')

export const isPerfect = ({ marks }: Pick<DailyResult, 'marks'>): boolean =>
  marks.every((mark) => mark === 'first')

/** The puzzles that needed help, for Blunder Puzzles: any help counts as a miss there. */
export const missedDaily = (results: DailyResults): DailyResult[] =>
  Object.values(results).filter((result) => !isPerfect(result))

/** Days solved in a row up to `today`, or up to yesterday while today's is still open. */
export function dailyStreak(results: DailyResults, today: Day): number {
  const solved = (day: Day) => {
    const result = results[day]
    return result !== undefined && isSolved(result)
  }
  let days = 0
  for (let day = results[today] ? today : shiftDay(today, -1); solved(day); day = shiftDay(day, -1)) days += 1
  return days
}

const SQUARES: Readonly<Record<DailyMark, string>> = { first: '🟩', helped: '🟨', shown: '⬛' }

export const squaresOf = (marks: readonly DailyMark[]): string => marks.map((mark) => SQUARES[mark]).join('')

/** What a player sends to a friend: how it went, never a move. */
export function shareText({
  day,
  marks,
  streak,
  origin,
}: {
  day: Day
  marks: readonly DailyMark[]
  streak: number
  origin: string
}): string {
  const run = streak > 1 ? ` · ${streak} days in a row` : ''
  return `Castle Vision Daily Puzzle #${puzzleNumber(day)}\n${squaresOf(marks)}${run}\n${origin}/daily?via=daily`
}
