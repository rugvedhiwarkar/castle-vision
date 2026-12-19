import { describe, expect, it } from 'vitest'
import { seededRng } from '@/lib/random'
import {
  InsufficientPuzzlesError,
  countAvailable,
  createSet,
  cycleStats,
  cycleTargetMs,
  isSetComplete,
  nextPuzzleId,
  recordAttempt,
  remainingInCycle,
  startNextCycle,
  type PoolPuzzleRef,
  type WoodpeckerSet,
} from './model'

const T0 = 1_700_000_000_000
const pool: PoolPuzzleRef[] = Array.from({ length: 50 }, (_, i) => ({
  id: `p${i}`,
  rating: 600 + i * 20,
  themes: i % 2 === 0 ? ['fork', 'middlegame'] : ['pin', 'endgame'],
}))

const makeSet = (size = 3, targetCycles = 2): WoodpeckerSet =>
  createSet(
    pool,
    { name: '  Test set ', size, ratingRange: [800, 1200], targetCycles },
    { rng: seededRng(9), now: T0, id: 'set-1' },
  )

const cycleAt = (set: WoodpeckerSet, index: number) => {
  const cycle = set.cycles[index]
  if (!cycle) throw new Error(`no cycle ${index}`)
  return cycle
}

const solveCycle = (set: WoodpeckerSet, results: readonly (readonly [boolean, number])[]): WoodpeckerSet =>
  results.reduce((current, [solved, ms], i) => recordAttempt(current, { solved, ms }, T0 + i), set)

describe('createSet', () => {
  it('samples within the rating range, easiest first, and opens cycle 1', () => {
    const set = makeSet(10)
    const ratings = set.puzzleIds.map((id) => pool.find((p) => p.id === id)?.rating ?? -1)
    expect(set.puzzleIds).toHaveLength(10)
    expect(new Set(set.puzzleIds).size).toBe(10)
    expect(ratings.every((r) => r >= 800 && r <= 1200)).toBe(true)
    expect(ratings).toEqual(ratings.toSorted((a, b) => a - b))
    expect(set.name).toBe('Test set')
    expect(set.cycles).toEqual([{ startedAt: T0, completedAt: null, attempts: [] }])
    expect(set.themes).toEqual([])
    expect(set.schedule).toBeNull()
  })

  it('draws only puzzles with the chosen themes and keeps the schedule', () => {
    const set = createSet(
      pool,
      {
        name: 'Forks',
        size: 5,
        ratingRange: [600, 1600],
        themes: ['fork'],
        schedule: { perDay: 10, days: [1, 3, 5] },
      },
      { rng: seededRng(4), now: T0, id: 'forks' },
    )
    expect(set.puzzleIds.every((id) => pool.find((p) => p.id === id)?.themes.includes('fork'))).toBe(true)
    expect(set.themes).toEqual(['fork'])
    expect(set.schedule).toEqual({ perDay: 10, days: [1, 3, 5] })
  })

  it('is reproducible for a seed', () => {
    expect(makeSet(10).puzzleIds).toEqual(makeSet(10).puzzleIds)
  })

  it('rejects ranges without enough puzzles', () => {
    expect(countAvailable(pool, [800, 1200])).toBe(21)
    expect(countAvailable(pool, [800, 1200], ['fork'])).toBe(11)
    expect(() => makeSet(22)).toThrow(InsufficientPuzzlesError)
  })
})

describe('cycle progression', () => {
  it('walks the set in order and completes the cycle on the last attempt', () => {
    let set = makeSet()
    expect(nextPuzzleId(set)).toBe(set.puzzleIds[0])
    set = recordAttempt(set, { solved: true, ms: 1000 }, T0 + 1)
    expect(nextPuzzleId(set)).toBe(set.puzzleIds[1])
    expect(set.cycles[0]?.attempts[0]).toEqual({ solved: true, ms: 1000, at: T0 + 1 })
    expect(remainingInCycle(set)).toBe(2)
    set = solveCycle(set, [
      [false, 2000],
      [true, 3000],
    ])
    expect(nextPuzzleId(set)).toBeNull()
    expect(set.cycles[0]?.completedAt).not.toBeNull()
    expect(recordAttempt(set, { solved: true, ms: 1 }, T0)).toBe(set)
  })

  it('only starts a new cycle once the current one is complete', () => {
    const set = makeSet()
    expect(startNextCycle(set, T0)).toBe(set)
    const done = solveCycle(set, [
      [true, 1],
      [true, 1],
      [true, 1],
    ])
    const next = startNextCycle(done, T0 + 99)
    expect(next.cycles).toHaveLength(2)
    expect(nextPuzzleId(next)).toBe(set.puzzleIds[0])
  })

  it('finishes after the target number of cycles', () => {
    let set = makeSet(1, 2)
    set = solveCycle(set, [[true, 1]])
    expect(isSetComplete(set)).toBe(false)
    set = solveCycle(startNextCycle(set, T0), [[true, 1]])
    expect(isSetComplete(set)).toBe(true)
    expect(startNextCycle(set, T0)).toBe(set)
  })
})

describe('cycleStats', () => {
  it('summarises attempts', () => {
    const set = solveCycle(makeSet(4), [
      [true, 1000],
      [false, 3000],
      [true, 2000],
    ])
    expect(cycleStats(set, cycleAt(set, 0))).toEqual({
      attempted: 3,
      solved: 2,
      accuracy: 67,
      totalMs: 6000,
      averageMs: 2000,
      progress: 0.75,
    })
  })

  it('handles an untouched cycle', () => {
    const set = makeSet()
    expect(cycleStats(set, cycleAt(set, 0))).toMatchObject({ accuracy: null, averageMs: null, progress: 0 })
  })
})

describe('cycleTargetMs', () => {
  it('halves the previous completed cycle', () => {
    const done = solveCycle(makeSet(), [
      [true, 10_000],
      [true, 20_000],
      [false, 30_000],
    ])
    const next = startNextCycle(done, T0)
    expect(cycleTargetMs(next, 0)).toBeNull()
    expect(cycleTargetMs(next, 1)).toBe(30_000)
  })
})

describe('set sources', () => {
  it('records where a set’s puzzles came from, the pool by default', () => {
    const deps = { rng: seededRng(1), now: T0, id: 's' }
    expect(createSet(pool, { name: 'a', size: 3, ratingRange: [600, 1600] }, deps).source).toBe('pool')
    const mistakes = createSet(
      [{ id: 'game:g:5', rating: 1100, themes: ['fork'] }, ...pool.slice(0, 2)],
      { name: 'b', size: 3, ratingRange: [600, 1100], source: 'mistakes' },
      deps,
    )
    expect(mistakes.source).toBe('mistakes')
    expect(mistakes.puzzleIds).toContain('game:g:5')
  })
})
