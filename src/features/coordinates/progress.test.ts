import { describe, expect, it } from 'vitest'
import { SQUARES } from '@/lib/chess/square'
import type { RoundResult } from './model'
import { coachRemark, coordinateStats, coordinateWarmup } from './progress'
import { EMPTY_BOOK, type SquareAttempt, type SquareRecords } from './squareStats'

const NOON = new Date(2026, 10, 18, 12).getTime()
const right = (ms = 1000): SquareAttempt => ({ ms, correct: true })
const wrong = (ms = 1000): SquareAttempt => ({ ms, correct: false })

const allRight = (): SquareRecords =>
  Object.fromEntries(SQUARES.map((square) => [square, [right(), right()]]))

function withFile(file: string, answers: SquareAttempt[]): SquareRecords {
  const records = allRight()
  for (const square of SQUARES.filter((candidate) => candidate.startsWith(file))) records[square] = answers
  return records
}

let nextId = 0
const round = (overrides: Partial<RoundResult> = {}): RoundResult => ({
  id: `r${nextId++}`,
  mode: 'find',
  orientation: 'white',
  length: 30,
  survival: false,
  focus: 'all',
  showCoordinates: false,
  step: null,
  startedAt: NOON - 30_000,
  finishedAt: NOON,
  correct: 18,
  mistakes: 2,
  scoring: 'one-try',
  ...overrides,
})

describe('coachRemark', () => {
  it('says nothing without enough answers', () => {
    expect(coachRemark({}, 'white')).toBeNull()
  })

  it('names a slow file', () => {
    expect(coachRemark(withFile('h', [right(2000), right(2000)]), 'black')).toBe(
      'The h-file is slowing you down as Black. A Weak squares round will bring it up.',
    )
  })

  it('names a file that loses points', () => {
    expect(coachRemark(withFile('a', [wrong(), right()]), 'white')).toContain(
      'The a-file is costing you points as White',
    )
  })

  it('names a rank too', () => {
    const records = allRight()
    for (const square of SQUARES.filter((candidate) => candidate.endsWith('7'))) {
      records[square] = [right(2000), right(2000)]
    }
    expect(coachRemark(records, 'white')).toContain('Rank 7 is slowing you down')
  })

  it('says so when every line is holding up', () => {
    expect(coachRemark(allRight(), 'white')).toContain('No file or rank is holding you back')
  })
})

describe('coordinateStats', () => {
  it('compares the latest rounds with the ones before', () => {
    const history = [
      ...Array.from({ length: 20 }, () => round({ correct: 9, mistakes: 1 })),
      ...Array.from({ length: 20 }, () => round({ correct: 7, mistakes: 3 })),
    ]
    expect(coordinateStats(history, EMPTY_BOOK)).toMatchObject({
      rounds: 40,
      recentAccuracy: 90,
      change: 20,
    })
  })

  it('leaves out old-rules rounds, path steps and rounds with too few answers', () => {
    const history = [
      round({ scoring: 'retry' }),
      round({ step: 'files' }),
      round({ correct: 1, mistakes: 0 }),
    ]
    expect(coordinateStats(history, EMPTY_BOOK)).toMatchObject({
      rounds: 3,
      recentAccuracy: null,
      change: null,
      trend: [],
    })
  })

  it('counts solid squares per side and orders the trend oldest first', () => {
    const book = { ...EMPTY_BOOK, find: { white: allRight(), black: {} } }
    const stats = coordinateStats([round({ finishedAt: 2 }), round({ finishedAt: 1 })], book)
    expect(stats.solid).toEqual({ white: 64, black: 0 })
    expect(stats.trend.map(({ at }) => at)).toEqual([1, 2])
  })
})

describe('coordinateWarmup', () => {
  it('offers a plain minute to someone with no weak squares known', () => {
    expect(coordinateWarmup([], EMPTY_BOOK, NOON)).toMatchObject({
      doneToday: false,
      reason: '',
      settings: { mode: 'find', length: 60, focus: 'all' },
    })
  })

  it('aims at the weaker side and names its squares', () => {
    const black: SquareRecords = { g6: [wrong(), wrong()], b3: [wrong(), right(), right(), right()] }
    const book = { ...EMPTY_BOOK, find: { white: {}, black } }
    expect(coordinateWarmup([], book, NOON)).toMatchObject({
      reason: 'g6 and b3 need work.',
      settings: { focus: 'weak', side: 'black' },
    })
  })

  it('knows when a round was already played today', () => {
    const yesterday = NOON - 86_400_000
    expect(coordinateWarmup([round()], EMPTY_BOOK, NOON).doneToday).toBe(true)
    expect(coordinateWarmup([round({ finishedAt: yesterday })], EMPTY_BOOK, NOON).doneToday).toBe(false)
  })
})
