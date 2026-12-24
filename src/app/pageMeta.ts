/**
 * What search engines, shared links and browser tabs call each public page (docs/plans/growth-10000.md). The build
 * writes one HTML file per page from this list (vite.previews.ts), so it imports nothing of the app.
 */

export const SITE_NAME = 'Castle Vision'

export interface PageMeta {
  path: string
  /** Without the site's name, which `documentTitle` adds. */
  title: string
  /** One or two sentences, at most 160 characters: search results cut longer ones. */
  description: string
  /** The preview picture, `public/previews/<name>.png` (npm run previews:art). */
  picture: string
}

export const HOME_META: PageMeta = {
  path: '/',
  title: 'Free Chess Training for Every Level',
  description:
    'Learn chess in your browser: courses, puzzles, endgames, games against a human-like engine and reviews of your own games. Free and open source.',
  picture: 'home',
}

/** Pages anyone may open and share. Pages about one player (the plan, games, stats) are left out. */
export const PUBLIC_PAGES: readonly PageMeta[] = [
  HOME_META,
  {
    path: '/courses',
    title: 'Free Chess Courses',
    description:
      'Interactive chess courses for beginners to club players: first moves, opening principles, the Vienna Game, the middlegame and endgames.',
    picture: 'home',
  },
  {
    path: '/courses/first-moves',
    title: 'First Moves: Learn to Play Chess',
    description:
      'Never played chess? Learn the board, how each piece moves, check, checkmate, castling and en passant, then play your first game.',
    picture: 'first-moves',
  },
  {
    path: '/courses/opening-principles',
    title: 'Opening Principles: Foundation',
    description:
      'How to start a chess game well: the centre, development, a safe king and the traps to avoid. For players rated about 400 to 1200.',
    picture: 'opening-principles',
  },
  {
    path: '/courses/opening-principles-advanced',
    title: 'Opening Principles: Advanced',
    description:
      'What to do when the opening rules argue, and how the opening decides the middlegame. For chess players rated about 1200 to 1800.',
    picture: 'opening-principles-advanced',
  },
  {
    path: '/courses/vienna',
    title: 'The Vienna Game',
    description:
      'A complete opening repertoire for White after 1.e4: the Vienna Game and its gambit, with an answer to the Sicilian, French, Caro-Kann and more.',
    picture: 'vienna',
  },
  {
    path: '/courses/middlegame-foundation',
    title: 'Middlegame: Foundation',
    description:
      'What to do once the opening is over: how to think, spot tactics, make a plan, attack the king and defend your own.',
    picture: 'middlegame-foundation',
  },
  {
    path: '/courses/endgame-fundamentals',
    title: 'Endgame Fundamentals',
    description:
      'The endings every club player needs: the basic mates, king and pawn endings, and rook endings up to Lucena and Philidor.',
    picture: 'endgame-fundamentals',
  },
  {
    path: '/puzzles',
    title: 'Chess Puzzles',
    description:
      'Solve chess puzzles from real games, matched to your level. Every puzzle has a hint and a solution, and the ones you miss come back.',
    picture: 'puzzles',
  },
  {
    path: '/daily',
    title: 'Daily Chess Puzzle',
    description:
      'One chess puzzle a day, the same for everyone. Solve it, keep your streak and send your result to a friend.',
    picture: 'puzzles',
  },
  {
    path: '/puzzles/themes',
    title: 'Chess Puzzles by Theme',
    description: 'Train one idea at a time: forks, pins, checkmates and more, with puzzles near your level.',
    picture: 'puzzles',
  },
  {
    path: '/puzzles/storm',
    title: 'Puzzle Storm',
    description: 'How many chess puzzles can you solve before the clock runs out?',
    picture: 'puzzles',
  },
  {
    path: '/train',
    title: 'Chess Training',
    description:
      'Puzzles, endgames, openings and the names of the squares: every way to train at chess, free.',
    picture: 'puzzles',
  },
  {
    path: '/analyse',
    title: 'Analyse Your Chess',
    description:
      'Review your own games, explore openings and check any position with Stockfish, in your browser.',
    picture: 'home',
  },
  {
    path: '/coordinates',
    title: 'Chess Coordinates Trainer',
    description:
      'Learn the names of the squares until you see them at once: find, name and hear them, from either side of the board.',
    picture: 'home',
  },
  {
    path: '/opening-practice',
    title: 'Opening Practice',
    description:
      'Practise the opening rules on real positions, then play them out from the opening against a human-like engine.',
    picture: 'opening-principles',
  },
  {
    path: '/endgames',
    title: 'Endgame Practice',
    description:
      'Play the most important chess endgames against perfect defence, and find the exact move where a win slips away.',
    picture: 'endgame-fundamentals',
  },
  {
    path: '/play',
    title: 'Play Chess Against Maia',
    description:
      'Play Maia, a chess engine that plays like a person, at a level close to yours, or a coach who comments on the game.',
    picture: 'home',
  },
  {
    path: '/analysis',
    title: 'Chess Analysis Board',
    description: 'Set up any position and analyse it with Stockfish, in your browser.',
    picture: 'home',
  },
  {
    path: '/openings/explorer',
    title: 'Chess Opening Explorer',
    description: 'See which moves players choose in any opening position, and how well they score.',
    picture: 'vienna',
  },
  {
    path: '/about',
    title: 'About Castle Vision',
    description:
      'What Castle Vision is, who made the free and open-source parts it is built on, and how to reach us.',
    picture: 'home',
  },
  {
    path: '/privacy',
    title: 'Privacy',
    description: 'What Castle Vision keeps, what it counts, and how to see or delete it.',
    picture: 'home',
  },
]

/** `Chess Puzzles · Castle Vision`; a title that names the site already is left as it is. */
export const documentTitle = ({ title }: Pick<PageMeta, 'title'>): string =>
  title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`

/** The browser tab's title at an address: the page's own, or that of the public page it belongs to, such as a course. */
export function titleAt(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/'
  // The home page's search title would be a mouthful in the tab of an open app.
  if (path === '/') return SITE_NAME
  const pages = PUBLIC_PAGES.filter((page) => path === page.path || path.startsWith(`${page.path}/`))
  const nearest = pages.toSorted((a, b) => b.path.length - a.path.length)[0]
  return nearest ? documentTitle(nearest) : SITE_NAME
}
