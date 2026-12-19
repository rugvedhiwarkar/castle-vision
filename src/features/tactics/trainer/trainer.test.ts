import { describe, expect, it } from 'vitest'
import { seededRng } from '@/lib/random'
import type { Puzzle } from '../puzzle'
import { matchesThemes } from '../themeFilter'
import { DEFAULT_GLICKO, glicko2, isProvisional, ratePuzzleAttempt } from './glicko'
import { pickPuzzle } from './selection'

describe('glicko2', () => {
  // The worked example in Glickman's paper (τ = 0.5).
  it('reproduces Glickman’s example', () => {
    const next = glicko2(
      { rating: 1500, deviation: 200, volatility: 0.06 },
      [
        { opponent: { rating: 1400, deviation: 30 }, score: 1 },
        { opponent: { rating: 1550, deviation: 100 }, score: 0 },
        { opponent: { rating: 1700, deviation: 300 }, score: 0 },
      ],
      0.5,
    )
    expect(next.rating).toBeCloseTo(1464.06, 1)
    expect(next.deviation).toBeCloseTo(151.52, 1)
    expect(next.volatility).toBeCloseTo(0.059_99, 4)
  })

  it('raises the rating after a solve and lowers it after a miss', () => {
    const solved = ratePuzzleAttempt(DEFAULT_GLICKO, 1500, true)
    const missed = ratePuzzleAttempt(DEFAULT_GLICKO, 1500, false)
    expect(solved.rating).toBeGreaterThan(1500)
    expect(missed.rating).toBeLessThan(1500)
    expect(solved.deviation).toBeLessThan(DEFAULT_GLICKO.deviation)
  })

  it('becomes confident after enough games', () => {
    let player = DEFAULT_GLICKO
    expect(isProvisional(player)).toBe(true)
    for (let i = 0; i < 40; i++) player = ratePuzzleAttempt(player, 1200, i % 3 !== 0)
    expect(isProvisional(player)).toBe(false)
  })
})

const puzzle = (id: string, rating: number, themes: string[]): Puzzle => ({
  id,
  fen: '8/8/8/8/8/8/8/K6k w - - 0 1',
  moves: ['a1a2', 'h1h2'],
  rating,
  themes,
})

describe('matchesThemes', () => {
  it('matches any or all selected themes; nothing selected matches everything', () => {
    expect(matchesThemes(['fork', 'endgame'], [])).toBe(true)
    expect(matchesThemes(['fork', 'endgame'], ['pin', 'fork'])).toBe(true)
    expect(matchesThemes(['fork', 'endgame'], ['pin', 'fork'], 'all')).toBe(false)
    expect(matchesThemes(['fork', 'endgame'], ['endgame', 'fork'], 'all')).toBe(true)
  })
})

describe('pickPuzzle', () => {
  const pool = [
    ...Array.from({ length: 20 }, (_, i) => puzzle(`f${i}`, 1000 + i * 10, ['fork'])),
    ...Array.from({ length: 20 }, (_, i) => puzzle(`p${i}`, 1500 + i * 10, ['pin'])),
  ]

  it('keeps to the selected themes near the target rating', () => {
    const picked = pickPuzzle(pool, {
      themes: ['fork'],
      match: 'any',
      target: 1100,
      played: new Set(),
      rng: seededRng(1),
    })
    expect(picked?.themes).toContain('fork')
    expect(Math.abs((picked?.rating ?? 0) - 1100)).toBeLessThanOrEqual(150)
  })

  it('widens the window when nothing is near', () => {
    const picked = pickPuzzle(pool, {
      themes: ['pin'],
      match: 'any',
      target: 600,
      played: new Set(),
      rng: seededRng(2),
    })
    expect(picked?.id.startsWith('p')).toBe(true)
  })

  it('avoids played puzzles until none are left', () => {
    const played = new Set(pool.filter((p) => p.id !== 'f7').map((p) => p.id))
    const picked = pickPuzzle(pool, {
      themes: ['fork'],
      match: 'any',
      target: 1300,
      played,
      rng: seededRng(3),
    })
    expect(picked?.id).toBe('f7')
    const all = new Set(pool.map((p) => p.id))
    expect(
      pickPuzzle(pool, { themes: ['fork'], match: 'any', target: 1300, played: all, rng: seededRng(3) }),
    ).not.toBeNull()
  })

  it('returns null when no puzzle has the theme', () => {
    expect(
      pickPuzzle(pool, {
        themes: ['zugzwang'],
        match: 'any',
        target: 1200,
        played: new Set(),
        rng: Math.random,
      }),
    ).toBeNull()
  })
})
