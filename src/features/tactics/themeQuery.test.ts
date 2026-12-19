import { describe, expect, it } from 'vitest'
import { puzzlePlayer } from './puzzle'
import { THEME_CATEGORIES } from './themeFilter'
import { knownThemeIcons } from './themeIcons'
import { parseThemeQuery, themeTrainerPath } from './themeQuery'
import { matchingPuzzles } from './trainer/selection'

describe('theme query', () => {
  it('round-trips a selection through the URL', () => {
    const path = themeTrainerPath({ themes: ['fork', 'pin'], match: 'all' })
    expect(path).toBe('/puzzles?theme=fork&theme=pin&match=all')
    expect(parseThemeQuery(new URLSearchParams(path.split('?')[1]))).toEqual({
      themes: ['fork', 'pin'],
      match: 'all',
    })
  })

  it('is the plain trainer for the healthy mix', () => {
    expect(themeTrainerPath({ themes: [], match: 'all' })).toBe('/puzzles')
    expect(parseThemeQuery(new URLSearchParams())).toEqual({ themes: [], match: 'any' })
  })

  it('drops unknown and repeated themes, and match with a single theme', () => {
    expect(parseThemeQuery(new URLSearchParams('theme=fork&theme=bogus&theme=fork&match=all'))).toEqual({
      themes: ['fork'],
      match: 'any',
    })
  })
})

describe('theme icons', () => {
  it('cover every theme in the catalogue', () => {
    const icons = new Set(knownThemeIcons())
    const missing = THEME_CATEGORIES.flatMap((category) => category.themes)
      .map((theme) => theme.key)
      .filter((key) => !icons.has(key))
    expect(missing).toEqual([])
  })
})

describe('play as', () => {
  const white = {
    id: 'w',
    fen: '8/8/8/8/8/8/8/K6k b - - 0 1',
    moves: ['h1h2', 'a1a2'],
    rating: 1000,
    themes: [],
  }
  const black = {
    id: 'b',
    fen: '8/8/8/8/8/8/8/K6k w - - 0 1',
    moves: ['a1a2', 'h1h2'],
    rating: 1000,
    themes: [],
  }

  it('reads the solving side from the FEN', () => {
    expect(puzzlePlayer(white)).toBe('white')
    expect(puzzlePlayer(black)).toBe('black')
  })

  it('filters puzzles by the side to play', () => {
    const pool = [white, black]
    expect(matchingPuzzles(pool, { themes: [], match: 'any', playAs: 'white' }).map((p) => p.id)).toEqual([
      'w',
    ])
    expect(matchingPuzzles(pool, { themes: [], match: 'any' })).toHaveLength(2)
  })
})
