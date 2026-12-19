import { describe, expect, it } from 'vitest'
import { pick, seededRng, shuffle } from './random'

describe('seededRng', () => {
  it('produces values in [0, 1)', () => {
    const rng = seededRng(123)
    for (let i = 0; i < 10_000; i++) {
      const value = rng()
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(1)
    }
  })

  it('differs between seeds', () => {
    expect(seededRng(1)()).not.toBe(seededRng(2)())
  })
})

describe('pick', () => {
  it('throws on an empty list', () => {
    expect(() => pick([], () => 0)).toThrow(RangeError)
  })

  it('selects by rng position', () => {
    expect(pick(['a', 'b', 'c'], () => 0.5)).toBe('b')
  })
})

describe('shuffle', () => {
  it('returns a reordered copy with the same items', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8]
    const shuffled = shuffle(items, seededRng(7))
    expect(shuffled.toSorted((a, b) => a - b)).toEqual(items)
    expect(shuffled).not.toEqual(items)
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('is reproducible with a seeded rng', () => {
    expect(shuffle(['a', 'b', 'c', 'd'], seededRng(1))).toEqual(shuffle(['a', 'b', 'c', 'd'], seededRng(1)))
  })
})
