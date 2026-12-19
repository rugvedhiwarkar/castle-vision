import { THEME_KEYS, type ThemeMatch } from './themeFilter'

/**
 * The trainer's theme selection lives in the URL (`/puzzles?theme=fork&theme=pin&match=all`),
 * so a plain `/puzzles` is always the healthy mix, and a themed session can be bookmarked,
 * reloaded or reached from any page with an ordinary link.
 */
export interface ThemeQuery {
  themes: readonly string[]
  match: ThemeMatch
}

const THEME_PARAM = 'theme'
const MATCH_PARAM = 'match'

/** Reads a selection, dropping unknown and repeated themes; `match` only matters for two or more. */
export function parseThemeQuery(params: URLSearchParams): ThemeQuery {
  const themes = [...new Set(params.getAll(THEME_PARAM).filter((theme) => THEME_KEYS.has(theme)))]
  const match: ThemeMatch = themes.length > 1 && params.get(MATCH_PARAM) === 'all' ? 'all' : 'any'
  return { themes, match }
}

/** The trainer URL for a selection: `/puzzles` for the healthy mix. */
export function themeTrainerPath({ themes, match }: ThemeQuery): string {
  const params = new URLSearchParams()
  for (const theme of themes) params.append(THEME_PARAM, theme)
  if (themes.length > 1 && match === 'all') params.set(MATCH_PARAM, 'all')
  const query = params.toString()
  return query ? `/puzzles?${query}` : '/puzzles'
}
