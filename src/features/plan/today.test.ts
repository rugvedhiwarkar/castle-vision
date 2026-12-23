import { describe, expect, it } from 'vitest'
import { countToday, sessionStatus, type TodayActivity } from './today'

const NOTHING: TodayActivity = {
  puzzles: 0,
  stormRuns: 0,
  openingMoves: 0,
  blunderPuzzles: 0,
  openings: { due: 4, newAvailable: 10 },
  woodpecker: null,
}

const puzzles = (count: number) =>
  sessionStatus({ kind: 'puzzles', minutes: 20 }, { ...NOTHING, puzzles: count })

const set = (goal: number | null, doneToday: number) =>
  sessionStatus({ kind: 'woodpecker', minutes: 20 }, { ...NOTHING, woodpecker: { goal, doneToday } })

const openings = (due: number, newAvailable: number, openingMoves: number) =>
  sessionStatus(
    { kind: 'openings', minutes: 10 },
    { ...NOTHING, openingMoves, openings: { due, newAvailable } },
  )

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime()

describe('sessionStatus', () => {
  it('counts a rated puzzle for each planned minute', () => {
    expect([0, 1, 19, 20].map(puzzles)).toEqual(['new', 'started', 'started', 'done'])
  })

  it('follows the Woodpecker goal, and never finishes a set without one', () => {
    expect([set(20, 0), set(20, 5), set(20, 20), set(null, 50)]).toEqual([
      'new',
      'started',
      'done',
      'started',
    ])
  })

  it('finishes openings when nothing is left for today', () => {
    expect([openings(4, 0, 0), openings(1, 0, 3), openings(0, 0, 4)]).toEqual(['new', 'started', 'done'])
  })
})

describe('countToday', () => {
  it('counts from midnight', () => {
    expect(countToday([at(22, 23), at(23, 0), at(23, 9)], at(23, 10))).toBe(2)
  })
})
