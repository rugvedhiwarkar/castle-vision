/**
 * What needs an account while signing in is required (docs/plans/sign-in-wall.md, "Features first"). Everything else is
 * open to anyone: puzzles, Storm, Play, coordinates, the practice pages, the explorer and the analysis board.
 */

export const GATED_FEATURES = ['courses', 'games', 'plan', 'stats', 'woodpecker', 'blunders'] as const
export type GatedFeature = (typeof GATED_FEATURES)[number]

/**
 * The chapters of each course anyone may take: its introduction, where Viktor only talks, and its first lesson. Listed
 * here so the gate does not load every course; a test keeps the list right.
 */
export const OPEN_CHAPTERS: Readonly<Record<string, readonly string[]>> = {
  'first-moves': ['welcome', 'board'],
  'opening-principles': ['introduction', 'centre'],
  vienna: ['introduction'],
  'endgame-fundamentals': ['introduction', 'ladder'],
  'middlegame-foundation': ['introduction', 'scan'],
  'opening-principles-advanced': ['introduction', 'tempi'],
}

/** The feature `pathname` belongs to, if it needs an account. */
export function gatedFeature(pathname: string): GatedFeature | null {
  const [area, second, page, chapter] = pathname.split('/').filter(Boolean)
  switch (area) {
    case 'plan':
    case 'stats':
    case 'games':
      return area
    case 'puzzles':
      return second === 'woodpecker' ? 'woodpecker' : second === 'mistakes' ? 'blunders' : null
    case 'courses':
      // The list of courses and a course's own page show what there is to learn.
      if (!second || !page) return null
      return chapter && OPEN_CHAPTERS[second]?.includes(chapter) ? null : 'courses'
    case 'openings':
      return second === 'review' ? 'courses' : null
    default:
      return null
  }
}
