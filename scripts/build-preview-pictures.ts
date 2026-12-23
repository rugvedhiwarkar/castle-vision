/**
 * Builds the pictures shown when a page of Castle Vision is shared (src/app/pageMeta.ts), in the look of
 * docs/video/profile-design.md.
 *
 *   npm run previews:art        public/previews/<name>.png
 */
import { resolve } from 'node:path'
import { Chess } from 'chess.js'
import { at, board, GROUND, INK, savePictures, wordmark, type Picture, type Tone } from './lib/socialArt.ts'

const OUT = resolve('public/previews')
const [WIDTH, HEIGHT] = [1200, 630]
const BOARD = 510

interface Preview {
  file: string
  title: string
  tone: Tone
  /** A position, or the moves that lead to it, played by chess.js so no picture shows an impossible one. */
  position: { fen: string } | { moves: string }
}

const PREVIEWS: readonly Preview[] = [
  {
    file: 'home',
    title: 'Free Chess Training for Every Level',
    tone: 'dark',
    // Morphy's Opera Game (1858) before 16.Qb8+.
    position: { fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16' },
  },
  { file: 'first-moves', title: 'Learn to Play Chess', tone: 'light', position: { moves: 'e4' } },
  {
    file: 'opening-principles',
    title: 'Opening Principles: Foundation',
    tone: 'light',
    position: { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O' },
  },
  {
    file: 'opening-principles-advanced',
    title: 'Opening Principles: Advanced',
    tone: 'dark',
    position: { moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7' },
  },
  { file: 'vienna', title: 'The Vienna Game', tone: 'dark', position: { moves: 'e4 e5 Nc3 Nf6 f4' } },
  {
    file: 'middlegame-foundation',
    title: 'Middlegame: Foundation',
    tone: 'light',
    // Morphy's Opera Game again, before 10.Nxb5.
    position: { moves: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5' },
  },
  {
    file: 'endgame-fundamentals',
    title: 'Endgame Fundamentals',
    tone: 'dark',
    // Réti's study (1921): White to move draws.
    position: { fen: '7K/8/k1P5/7p/8/8/8/8 w - - 0 1' },
  },
  {
    file: 'puzzles',
    title: 'Can You Find the Move?',
    tone: 'light',
    position: { fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16' },
  },
]

function fenOf(position: Preview['position']): string {
  if ('fen' in position) return new Chess(position.fen).fen()
  const chess = new Chess()
  for (const move of position.moves.split(' ')) chess.move(move)
  return chess.fen()
}

const picture = ({ file, title, tone, position }: Preview): Picture => ({
  file: `${file}.png`,
  width: WIDTH,
  height: HEIGHT,
  background: GROUND[tone],
  body:
    at(
      `left:60px;top:60px;width:510px;height:${BOARD}px;display:flex;flex-direction:column;justify-content:space-between;color:${INK[tone]}`,
      `<h1 style="font-size:70px">${title}</h1>${wordmark(tone, 84)}`,
    ) + at('right:60px;top:60px', board(fenOf(position), BOARD, 18)),
})

await savePictures(PREVIEWS.map(picture), OUT)
console.log(`${PREVIEWS.length} pictures in ${OUT}`)
