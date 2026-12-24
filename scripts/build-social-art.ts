/**
 * Builds the artwork for YouTube and Instagram in the look the owner chose on 2026-12-23, "The
 * Chessboard" (docs/video/profile-design.md): light and dark take turns, so the Instagram grid
 * reads as a chessboard, and every picture starts with a real position.
 *
 *   npm run social:art        profile pictures, covers and example posts, in media/social/
 */
import { resolve } from 'node:path'
import {
  at,
  board,
  boardPost,
  centred,
  GREEN,
  IVORY,
  largePiece,
  logo,
  reelCover,
  rook,
  savePictures,
  TAN,
  thumbnail,
  wordsPost,
  type Piece,
  type Picture,
  type Tone,
} from './lib/socialArt.ts'

const OUT = resolve('media/social')
const TAGLINE = 'Free Chess Training for Every Level'

/** Real positions, checked with chess.js. */
const POSITIONS = {
  /** Morphy's Opera Game (1858) before 16.Qb8+ Nxb8 17.Rd8#. */
  opera: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4',
  italian: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R',
}

const avatar = (): Picture => ({
  file: 'profile/profile-picture.png',
  width: 1024,
  height: 1024,
  background: GREEN,
  // Both sites crop to a circle, which the rook's foot stays well inside.
  body: centred('inset:0', rook(660)),
})

/**
 * YouTube shows the whole banner on a TV, the middle 423 px on a computer and the middle 1546×423
 * on a phone. The squares are a quarter of that strip, so it shows the board's ranks 6 to 3 and
 * cuts none in half, while a TV shows the board whole.
 */
function banner(): Picture {
  const strip = { top: 508, left: 507, width: 1546, height: 423 }
  const square = strip.height / 4
  const name = `<div style="display:flex;align-items:center;gap:40px">${logo(165)}<h1 style="font-size:102px;white-space:nowrap;color:${GREEN}">castle vision</h1></div>`
  return {
    file: 'profile/youtube-banner.png',
    width: 2560,
    height: 1440,
    background: IVORY,
    body:
      at(`left:1500px;top:${strip.top - 2 * square}px`, board(POSITIONS.opera, square * 8, 0)) +
      at(
        `left:${strip.left + 64}px;top:${strip.top}px;height:${strip.height}px;display:flex;flex-direction:column;justify-content:center;color:${GREEN}`,
        `${name}<p style="font-size:42px;margin-top:32px">${TAGLINE}</p>`,
      ),
  }
}

/** The middle of YouTube's banner, at Reddit's shape. */
const redditBanner = (): Picture => ({
  file: 'profile/reddit-banner.png',
  width: 1920,
  height: 384,
  background: IVORY,
  body: at(
    'left:0;top:-348px;width:2560px;height:1440px;transform:scale(.75);transform-origin:0 0',
    banner().body,
  ),
})

/** Discord's profile banner, also the picture on its cards. The profile picture covers its lower left corner. */
function discordBanner(): Picture {
  const height = 480
  const square = height / 4
  return {
    file: 'profile/discord-banner.png',
    width: 1360,
    height,
    background: IVORY,
    body:
      at(`left:760px;top:${-2 * square}px`, board(POSITIONS.opera, square * 8, 0)) +
      at(
        `left:64px;top:80px;color:${GREEN}`,
        `<div style="display:flex;align-items:center;gap:26px">${logo(112)}<h1 style="font-size:72px;white-space:nowrap;color:${GREEN}">castle vision</h1></div><p style="font-size:32px;margin-top:24px;white-space:nowrap">${TAGLINE}</p>`,
      ),
  }
}

/** A story-sized cover; Instagram shows a circle from its middle. */
const highlight = (name: string, piece: Piece | null, tone: Tone): Picture => ({
  file: `profile/highlight-${name.toLowerCase()}.png`,
  width: 1080,
  height: 1920,
  background: tone === 'light' ? TAN : GREEN,
  body: centred('inset:0', piece ? largePiece(piece, 480, tone) : rook(430)),
})

const TONES: readonly Tone[] = ['light', 'dark']

const PICTURES: Picture[] = [
  avatar(),
  banner(),
  redditBanner(),
  discordBanner(),
  highlight('Start', null, 'dark'),
  highlight('Puzzles', 'N', 'light'),
  highlight('Lessons', 'B', 'dark'),
  highlight('Endgames', 'K', 'light'),
  highlight('Games', 'Q', 'dark'),
  ...TONES.flatMap((tone) => [
    boardPost(`examples/puzzle-${tone}.png`, 'White mates in two', POSITIONS.opera, tone),
    wordsPost(`examples/lesson-${tone}.png`, 'Three rules for every opening', 'N', tone),
    reelCover(`examples/clip-cover-${tone}.png`, 'Lost, or a draw?', 'K', tone),
    thumbnail(`examples/thumbnail-${tone}.png`, 'Three opening rules', POSITIONS.italian, tone),
  ]),
]

await savePictures(PICTURES, OUT)
console.log(`${PICTURES.length} pictures in ${OUT}`)
