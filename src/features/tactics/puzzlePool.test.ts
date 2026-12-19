import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'
import { preparePuzzle } from './puzzle'
import { decodePool } from './puzzlePool'

const POOL_FILE = new URL('../../../public/data/puzzles.v2.json', import.meta.url)

describe('bundled puzzle pool', () => {
  const pool = decodePool(JSON.parse(readFileSync(POOL_FILE, 'utf8')))

  it('has unique ids sorted by rating', () => {
    expect(pool.byId.size).toBe(pool.puzzles.length)
    const ratings = pool.puzzles.map((puzzle) => puzzle.rating)
    expect(ratings).toEqual(ratings.toSorted((a, b) => a - b))
  })

  it('covers every Woodpecker level with enough puzzles for the largest set', () => {
    for (const [min, max] of [
      [600, 1000],
      [800, 1300],
      [1100, 1600],
      [1400, 2000],
    ] as const) {
      expect(pool.puzzles.filter((p) => p.rating >= min && p.rating <= max).length).toBeGreaterThanOrEqual(
        500,
      )
    }
  })

  it('can serve every Lichess theme', () => {
    const counts = new Map<string, number>()
    for (const puzzle of pool.puzzles)
      for (const theme of puzzle.themes) counts.set(theme, (counts.get(theme) ?? 0) + 1)
    const thin = ['fork', 'pin', 'smotheredMate', 'underPromotion', 'enPassant', 'anastasiaMate'].filter(
      (theme) => (counts.get(theme) ?? 0) < 100,
    )
    expect(thin).toEqual([])
  })

  it('contains only legal, replayable puzzles', () => {
    const invalid = pool.puzzles.filter((puzzle) => {
      try {
        preparePuzzle(puzzle)
        return false
      } catch {
        return true
      }
    })
    expect(invalid.map((puzzle) => puzzle.id)).toEqual([])
    // Replaying the whole pool takes about a minute alone on a laptop, and several times that
    // while the rest of the suite runs alongside it.
  }, 600_000)
})

describe('decodePool', () => {
  it('rejects unknown format versions', () => {
    expect(() => decodePool({ version: 1, source: '', generatedAt: '', puzzles: [] })).toThrow(ZodError)
  })

  it('decodes tuple rows', () => {
    const pool = decodePool({
      version: 2,
      source: 'test',
      generatedAt: '2026-01-01T00:00:00Z',
      puzzles: [['abc', '8/8/8/8/8/8/8/K6k w - - 0 1', 'a1a2 h1h2', 900, 'fork pin']],
    })
    expect(pool.puzzles[0]).toEqual({
      id: 'abc',
      fen: '8/8/8/8/8/8/8/K6k w - - 0 1',
      moves: ['a1a2', 'h1h2'],
      rating: 900,
      themes: ['fork', 'pin'],
    })
  })
})
