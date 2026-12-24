/**
 * Which puzzle belongs to which day. Everyone gets the same one on the same date, by the player's own calendar, so
 * friends can compare; the days are plain dates, untouched by time zones and summer time.
 */

/** A calendar date, `2026-12-24`. */
export type Day = string

/** Puzzle number 1. A Thursday, so the list starts there in its week (scripts/build-daily-puzzles.ts). */
export const FIRST_DAY: Day = '2026-12-24'

const DAY_MS = 24 * 60 * 60 * 1000
const two = (value: number) => String(value).padStart(2, '0')

/** The player's date at `at`. */
export function dayAt(at: number): Day {
  const date = new Date(at)
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

export const shiftDay = (day: Day, days: number): Day =>
  new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10)

/** The puzzle's number, from 1; a clock set before the first day gets the first puzzle. */
export const puzzleNumber = (day: Day): number =>
  Math.max(1, Math.round((Date.parse(day) - Date.parse(FIRST_DAY)) / DAY_MS) + 1)

/** The day's entry in a list of puzzles, which starts over once it has been used up. */
export function puzzleFor<T>(puzzles: readonly T[], day: Day): T {
  const puzzle = puzzles[(puzzleNumber(day) - 1) % puzzles.length]
  if (puzzle === undefined) throw new RangeError('There are no daily puzzles')
  return puzzle
}
