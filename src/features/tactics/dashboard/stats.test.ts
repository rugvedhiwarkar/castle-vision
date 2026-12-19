import { describe, expect, it } from 'vitest'
import {
  performance,
  roundsInPeriod,
  strengthsAndWeaknesses,
  summarizePeriod,
  themeStats,
  type RatedRound,
} from './stats'

const DAY = 86_400_000
const round = (puzzleId: string, daysAgo: number, solved: boolean, rating = 1500): RatedRound => ({
  puzzleId,
  at: 100 * DAY - daysAgo * DAY,
  solved,
  puzzleRating: 1200,
  rating,
})

describe('dashboard stats', () => {
  it('estimates performance from puzzle ratings and results', () => {
    expect(performance([])).toBeNull()
    expect(
      performance([
        { solved: true, puzzleRating: 1200 },
        { solved: false, puzzleRating: 1200 },
      ]),
    ).toBe(1200)
    expect(performance([{ solved: true, puzzleRating: 1200 }])).toBe(1600)
  })

  it('keeps the rounds within a period, oldest first', () => {
    const newestFirst = [round('c', 1, true), round('b', 10, true), round('a', 40, false)]
    expect(roundsInPeriod(newestFirst, '7d', 100 * DAY).map((r) => r.puzzleId)).toEqual(['c'])
    expect(roundsInPeriod(newestFirst, '30d', 100 * DAY).map((r) => r.puzzleId)).toEqual(['b', 'c'])
    expect(roundsInPeriod(newestFirst, 'all', 100 * DAY).map((r) => r.puzzleId)).toEqual(['a', 'b', 'c'])
  })

  it('summarizes a period with its rating change', () => {
    const summary = summarizePeriod([round('a', 2, true, 1510), round('b', 1, false, 1490)], 1500)
    expect(summary).toMatchObject({ played: 2, solved: 1, solveRate: 0.5, ratingChange: -10 })
  })

  it('splits themes into strengths and weaknesses against overall performance', () => {
    const themes: Record<string, string[]> = { f: ['fork', 'short'], p: ['pin'] }
    const rounds = [
      ...Array.from({ length: 6 }, (_, i) => round(`f${i}`, 1, true)),
      ...Array.from({ length: 6 }, (_, i) => round(`p${i}`, 1, i === 0)),
    ]
    const stats = themeStats(rounds, (id) => themes[id.charAt(0)])
    // Descriptive themes such as "short" are not ideas, so they're left out.
    expect(stats.map((stat) => stat.theme)).toEqual(['fork', 'pin'])
    const split = strengthsAndWeaknesses(stats, performance(rounds))
    expect(split.strengths.map((stat) => stat.theme)).toEqual(['fork'])
    expect(split.weaknesses.map((stat) => stat.theme)).toEqual(['pin'])
  })
})
