import type { Puzzle } from './puzzle'
import { THEME_CATEGORIES, type PuzzleTheme, type ThemeCategory } from './themeFilter'
import { matchingPuzzles, type PuzzleFilter } from './trainer/selection'

/**
 * What the theme menu shows, read from its address (`/puzzles/themes?group=motifs&theme=fork`). The group is named
 * beside the theme because a theme can belong to two (checkmate is under Mates and Goals).
 */

export const THEMES_PATH = '/puzzles/themes'

const GROUP_PARAM = 'group'
const THEME_PARAM = 'theme'

export function themeMenuPath(group: string, theme?: string): string {
  const params = new URLSearchParams({ [GROUP_PARAM]: group })
  if (theme) params.set(THEME_PARAM, theme)
  return `${THEMES_PATH}?${params.toString()}`
}

export interface ThemeMenu {
  group: ThemeCategory
  /** The theme on the board when one is trained at a time. */
  theme: PuzzleTheme
}

const holds = (group: ThemeCategory, key: string | null) => group.themes.some((theme) => theme.key === key)

/** The group and theme an address asks for, each falling back to the first; null only for an empty catalogue. */
export function parseThemeMenu(
  params: URLSearchParams,
  groups: readonly ThemeCategory[] = THEME_CATEGORIES,
): ThemeMenu | null {
  const askedGroup = params.get(GROUP_PARAM)
  const askedTheme = params.get(THEME_PARAM)
  const group =
    groups.find(({ id }) => id === askedGroup) ??
    groups.find((entry) => holds(entry, askedTheme)) ??
    groups[0]
  const theme = group?.themes.find(({ key }) => key === askedTheme) ?? group?.themes[0]
  return group && theme ? { group, theme } : null
}

/** The puzzle that shows a selection on the board: the matching one closest to the player's rating. */
export function examplePuzzle(pool: readonly Puzzle[], filter: PuzzleFilter, rating: number): Puzzle | null {
  let closest: Puzzle | null = null
  for (const puzzle of matchingPuzzles(pool, filter)) {
    if (!closest || Math.abs(puzzle.rating - rating) < Math.abs(closest.rating - rating)) closest = puzzle
  }
  return closest
}

const SMALL_WORDS = new Set(['and', 'in', 'of', 'or', 'the', 'to', 'vs'])

/** A catalogue name as a title: "Back rank mate" is "Back Rank Mate", and squares keep their small letter. */
export const themeTitle = (name: string): string =>
  name
    .split(' ')
    .map((word, index) =>
      (index > 0 && SMALL_WORDS.has(word)) || /^[a-h][1-8]$/.test(word)
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ')
