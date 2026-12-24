import { COACH } from '@/features/coach/persona'
import { LEVEL_BANDS } from '@/features/profiles/level'

/**
 * The names the Stats page shows for the details events carry. Course titles are kept here rather than read from
 * the courses, whose lessons would otherwise load with the page; a test keeps them in step with `COURSES`.
 */

export const COURSE_NAMES: Readonly<Record<string, string>> = {
  'first-moves': 'First Moves',
  'opening-principles': 'Opening Principles: Foundation',
  vienna: 'The Vienna Game',
  'endgame-fundamentals': 'Endgame Fundamentals',
  'middlegame-foundation': 'Middlegame: Foundation',
  'opening-principles-advanced': 'Opening Principles: Advanced',
  'chess-fundamentals': 'Chess Fundamentals',
}

const NAMES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  place: { app: 'Installed app', tab: 'Browser tab' },
  device: { phone: 'Phone', tablet: 'Tablet', computer: 'Computer' },
  level: {
    ...Object.fromEntries(LEVEL_BANDS.map((band) => [band.id, band.label])),
    none: 'Skipped',
  },
  opponent: { maia: 'Maia', coach: COACH.name },
  source: { lichess: 'Lichess', chesscom: 'Chess.com', pgn: 'PGN file' },
  provider: { discord: 'Discord', google: 'Google', lichess: 'Lichess' },
  course: COURSE_NAMES,
}

/** The links' sources; a test keeps them in step with `LINK_SOURCES`. */
const LINK_NAMES: Readonly<Record<string, string>> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  reddit: 'Reddit',
  lichess: 'Lichess',
  'hacker-news': 'Hacker News',
  'product-hunt': 'Product Hunt',
  discord: 'Discord',
  github: 'GitHub',
  daily: 'A shared Daily Puzzle',
}

/** `reddit` → `Reddit`, and `club-pune` → `Club: pune`. */
export function linkName(source: string): string {
  const [kind, code] = source.split('-')
  if (kind === 'club' || kind === 'creator') return `${kind === 'club' ? 'Club' : 'Creator'}: ${code}`
  return LINK_NAMES[source] ?? source
}

export type DetailKind = keyof typeof NAMES

/** A detail's name, or the detail itself for one the page has no name for yet. */
export const nameOf = (kind: DetailKind, detail: string): string => NAMES[kind]?.[detail] ?? (detail || '–')

/** `tab-phone` → `tab`, and `phone` for the second part. */
export const placeOf = (detail: string): string => detail.split('-')[0] ?? ''
export const deviceOf = (detail: string): string => detail.split('-')[1] ?? ''
