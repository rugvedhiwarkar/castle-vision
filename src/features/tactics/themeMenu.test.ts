import { describe, expect, it } from 'vitest'
import type { Puzzle } from './puzzle'
import { THEME_CATEGORIES } from './themeFilter'
import { examplePuzzle, parseThemeMenu, themeMenuPath, themeTitle } from './themeMenu'

const menuAt = (path: string) => {
  const menu = parseThemeMenu(new URL(path, 'https://example.test').searchParams)
  return menu && [menu.group.id, menu.theme.key]
}

const puzzle = (id: string, rating: number, themes: string[]): Puzzle => ({
  id,
  fen: '',
  moves: [],
  rating,
  themes,
})

describe('the theme menu’s address', () => {
  it('opens every theme in its own group', () => {
    for (const { id, themes } of THEME_CATEGORIES)
      for (const { key } of themes) expect(menuAt(themeMenuPath(id, key))).toEqual([id, key])
  })

  it('falls back to the first theme, and finds the group of a theme named alone', () => {
    expect(menuAt('/puzzles/themes')).toEqual(['phases', 'opening'])
    expect(menuAt('/puzzles/themes?group=motifs&theme=nonsense')).toEqual(['motifs', 'advancedPawn'])
    expect(menuAt('/puzzles/themes?theme=fork')).toEqual(['motifs', 'fork'])
  })
})

describe('examplePuzzle', () => {
  const pool = [puzzle('a', 900, ['fork']), puzzle('b', 1480, ['pin']), puzzle('c', 1600, ['fork', 'pin'])]

  it('shows the matching puzzle closest to the player’s rating', () => {
    expect(examplePuzzle(pool, { themes: ['fork'], match: 'any' }, 1500)?.id).toBe('c')
    expect(examplePuzzle(pool, { themes: ['fork', 'pin'], match: 'any' }, 1500)?.id).toBe('b')
    expect(examplePuzzle(pool, { themes: ['fork', 'pin'], match: 'all' }, 800)?.id).toBe('c')
  })

  it('has none when nothing matches', () => {
    expect(examplePuzzle(pool, { themes: ['skewer'], match: 'any' }, 1500)).toBeNull()
  })
})

describe('themeTitle', () => {
  it('capitalises the main words only', () => {
    expect(themeTitle('Mate in 5 or more')).toBe('Mate in 5 or More')
    expect(themeTitle('Attacking f2 or f7')).toBe('Attacking f2 or f7')
    expect(themeTitle('Capture the defender')).toBe('Capture the Defender')
  })
})
