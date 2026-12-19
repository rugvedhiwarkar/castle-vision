import { describe, expect, it } from 'vitest'
import { seededRng } from '@/lib/random'
import { SQUARES, isSquare, opposite, randomColor, randomSquare, squareShade } from './square'

describe('SQUARES', () => {
  it('contains all 64 unique squares', () => {
    expect(SQUARES).toHaveLength(64)
    expect(new Set(SQUARES).size).toBe(64)
    expect(SQUARES[0]).toBe('a1')
    expect(SQUARES.at(-1)).toBe('h8')
  })
})

describe('isSquare', () => {
  it.each(['a1', 'h8', 'e4'])('accepts %s', (value) => expect(isSquare(value)).toBe(true))
  it.each(['', 'a', 'a0', 'i1', 'a9', 'e44', 'E4'])('rejects %j', (value) =>
    expect(isSquare(value)).toBe(false),
  )
})

describe('squareShade', () => {
  it.each([
    ['a1', 'dark'],
    ['h1', 'light'],
    ['a8', 'light'],
    ['h8', 'dark'],
    ['e4', 'light'],
    ['d4', 'dark'],
  ] as const)('%s is %s', (square, shade) => expect(squareShade(square)).toBe(shade))
})

describe('opposite', () => {
  it('flips colours', () => {
    expect(opposite('white')).toBe('black')
    expect(opposite('black')).toBe('white')
  })
})

describe('randomSquare', () => {
  it('is deterministic for a given seed', () => {
    const a = seededRng(42)
    const b = seededRng(42)
    expect(Array.from({ length: 20 }, () => randomSquare(a))).toEqual(
      Array.from({ length: 20 }, () => randomSquare(b)),
    )
  })

  it('never returns the excluded square', () => {
    const rng = seededRng(7)
    for (let i = 0; i < 2000; i++) expect(randomSquare(rng, 'e4')).not.toBe('e4')
  })

  it('covers the whole board', () => {
    const rng = seededRng(1)
    const seen = new Set(Array.from({ length: 5000 }, () => randomSquare(rng)))
    expect(seen.size).toBe(64)
  })

  it('maps the full rng range onto valid squares', () => {
    expect(randomSquare(() => 0)).toBe('a1')
    expect(randomSquare(() => 0.999999)).toBe('h8')
  })
})

describe('randomColor', () => {
  it('returns both colours', () => {
    expect(randomColor(() => 0)).toBe('white')
    expect(randomColor(() => 0.99)).toBe('black')
  })
})
