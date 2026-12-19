import { describe, expect, it } from 'vitest'
import { seededRng } from '@/lib/random'
import { acceptsDraw, chooseMove, MIN_DRAW_PLY, thinkingDelayMs } from './maiaPlay'

const MOVES = [
  { uci: 'e2e4', probability: 0.6 },
  { uci: 'd2d4', probability: 0.3 },
  { uci: 'g1f3', probability: 0.07 },
  { uci: 'a2a4', probability: 0.03 },
]

describe('chooseMove', () => {
  it('plays the most likely move when focused', () => {
    expect(chooseMove(MOVES, 'focused', () => 0.99)).toBe('e2e4')
  })

  it('samples in proportion to probability, ignoring rare outliers', () => {
    const rng = seededRng(7)
    const counts = new Map<string, number>()
    for (let i = 0; i < 10_000; i++) {
      const move = chooseMove(MOVES, 'human', rng)
      counts.set(move, (counts.get(move) ?? 0) + 1)
    }
    // a2a4 is below 10% of e2e4's probability, so it is never chosen.
    expect(counts.has('a2a4')).toBe(false)
    // The rest keep their relative odds: 0.6 : 0.3 : 0.07 of 0.97.
    expect((counts.get('e2e4') ?? 0) / 10_000).toBeCloseTo(0.6 / 0.97, 1)
    expect((counts.get('d2d4') ?? 0) / 10_000).toBeCloseTo(0.3 / 0.97, 1)
    expect(counts.get('g1f3')).toBeGreaterThan(0)
  })

  it('plays weaker moves more often when gentle, but never ones people at its level don’t play', () => {
    const rng = seededRng(11)
    const moves = [...MOVES, { uci: 'h2h4', probability: 0.001 }]
    const counts = new Map<string, number>()
    for (let i = 0; i < 10_000; i++) {
      const move = chooseMove(moves, 'gentle', rng)
      counts.set(move, (counts.get(move) ?? 0) + 1)
    }
    // Below 2% of the favourite's probability: never.
    expect(counts.has('h2h4')).toBe(false)
    // a2a4 is ignored by the human style but chosen by the gentle one.
    expect(counts.get('a2a4')).toBeGreaterThan(0)
    // The favourite is picked less often than its raw 60%.
    expect((counts.get('e2e4') ?? 0) / 10_000).toBeLessThan(0.5)
  })

  it('requires a legal move', () => {
    expect(() => chooseMove([], 'human', () => 0)).toThrow(RangeError)
  })
})

describe('acceptsDraw', () => {
  it('declines in the opening and when Maia is doing well', () => {
    expect(acceptsDraw(0.1, MIN_DRAW_PLY - 1)).toBe(false)
    expect(acceptsDraw(0.6, 40)).toBe(false)
    expect(acceptsDraw(0.3, 40)).toBe(true)
  })
})

describe('thinkingDelayMs', () => {
  it('is brisker in the opening', () => {
    expect(thinkingDelayMs(2, () => 0)).toBeLessThan(thinkingDelayMs(30, () => 0))
    expect(thinkingDelayMs(30, () => 0.999)).toBeLessThan(1400)
  })
})
