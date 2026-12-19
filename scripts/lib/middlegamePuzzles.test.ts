import { describe, expect, it } from 'vitest'
import { bandOf, chooseSet, defenceKind, motifsOf, usable, type PuzzleRow } from './middlegamePuzzles.ts'

const row = (id: string, overrides: Partial<PuzzleRow> = {}): PuzzleRow => ({
  id,
  fen: '',
  moves: 'a2a3 a7a6',
  rating: 1100,
  deviation: 80,
  popularity: 90,
  plays: 2000,
  themes: ['fork', 'middlegame'],
  game: '',
  ...overrides,
})

describe('course puzzle sets', () => {
  it('maps Lichess themes to the course motifs', () => {
    expect(motifsOf(['fork', 'discoveredAttack', 'doubleCheck', 'short'])).toEqual(['fork', 'discovered'])
  })

  it('bands ratings inside the course range only', () => {
    expect(bandOf(799)).toBeNull()
    expect(bandOf(800)).toBe(800)
    expect(bandOf(1399)).toBe(1300)
    expect(bandOf(1400)).toBeNull()
  })

  it('uses the strict filter from 1000 and the relaxed one below', () => {
    expect(usable(row('a', { rating: 1000, plays: 500 }))).toBe(false)
    expect(usable(row('b', { rating: 900, plays: 500, popularity: 80, deviation: 100 }))).toBe(true)
  })

  it('leaves out endgames and long lines', () => {
    expect(usable(row('a', { themes: ['fork', 'endgame'] }))).toBe(false)
    expect(usable(row('b', { moves: 'a a a a a a a a' }))).toBe(false)
  })

  it('prefers clean puzzles, then popular ones, and orders them easy to hard', () => {
    const chosen = chooseSet(
      [
        row('mixed', { themes: ['fork', 'pin'], plays: 9000 }),
        row('popular', { plays: 5000, rating: 1150 }),
        row('plain', { plays: 3000, rating: 1120 }),
      ],
      'fork',
      2,
    )
    expect(chosen.map(({ id }) => id)).toEqual(['plain', 'popular'])
  })

  it('names what a flipped puzzle defends against', () => {
    expect(defenceKind(['mate', 'fork'])).toBe('mate')
    expect(defenceKind(['crushing', 'pin'])).toBe('pin')
    expect(defenceKind(['crushing'])).toBe('material')
    expect(defenceKind(['advantage', 'fork'])).toBeNull()
  })
})
