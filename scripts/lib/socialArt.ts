/**
 * The look of everything posted for Castle Vision, "The Chessboard" (docs/video/profile-design.md):
 * the colours, the logo, boards, and the layouts of posts, covers and thumbnails, as HTML that
 * Playwright photographs. Shared by the profile artwork, the posts and the board videos.
 *
 * The rook is taken from public/favicon.svg, never drawn here. The board and pieces are the app's
 * defaults, Castle wood and Castle, made for the project (scripts/build-castle-set.py), so a post
 * looks like the app it leads to.
 */
/* oxlint-disable no-await-in-loop -- one picture after another, from one page */
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright'

export type Tone = 'light' | 'dark'
export type Piece = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P'

export interface Picture {
  file: string
  width: number
  height: number
  background: string
  body: string
}

export const GREEN = '#232f28'
export const IVORY = '#ffefd6'
export const TAN = '#e5cfa8'
/** The green of bars and other shapes on a plain ground. */
export const MARK = '#3f8a5b'
/** Arrows and tinted squares on the board: brighter, to stand out on the dark wood too. */
const BOARD_MARK = '#4fd085'
export const GROUND: Record<Tone, string> = { light: IVORY, dark: GREEN }
export const INK: Record<Tone, string> = { light: GREEN, dark: IVORY }

const base64 = async (path: string) => (await readFile(path)).toString('base64')

const font = await base64('node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2')
const rookPaths = ((await readFile('public/favicon.svg', 'utf8')).match(/<path[^>]+>/g) ?? []).join('')
if (rookPaths === '') throw new Error('No rook found in public/favicon.svg')

const pieceImages = new Map<string, string>()
for (const colour of ['w', 'b']) {
  for (const piece of ['K', 'Q', 'R', 'B', 'N', 'P']) {
    const svg = await base64(`public/pieces/castle/${colour}${piece}.svg`)
    pieceImages.set(colour + piece, `data:image/svg+xml;base64,${svg}`)
  }
}

const boardImage = `data:image/webp;base64,${await base64('public/boards/castle-wood.webp')}`

export const pieceImage = (name: string, size: number, css = '') =>
  `<img src="${pieceImages.get(name)}" style="width:${size}px;height:${size}px;display:block;${css}">`

/**
 * One large piece on a plain ground, of the colour that stands out from it. A soft light lies behind it on dark
 * green, where the pieces' dark lines, such as the cross of the king, would otherwise disappear.
 */
export const largePiece = (piece: Piece, size: number, tone: Tone) =>
  tone === 'light'
    ? pieceImage(`b${piece}`, size)
    : `<div style="position:relative"><div style="position:absolute;z-index:-1;inset:${-size * 0.35}px;background:radial-gradient(closest-side,#5f8a71,#5f8a71a6 45%,#5f8a7133 75%,#5f8a7100)"></div>${pieceImage(`w${piece}`, size, 'position:relative')}</div>`

/** The approved rook without its square, cropped to its own edges. */
export const rook = (height: number) =>
  `<svg viewBox="133 51 246 410" style="height:${height}px;display:block">${rookPaths}</svg>`

export const logo = (size: number) =>
  `<div style="flex:none;width:${size}px;height:${size}px;border-radius:${size * 0.22}px;background:${GREEN};display:grid;place-items:center">${rook(size * 0.8)}</div>`

/** The logo with the name; on dark green the logo's own square disappears into the ground. */
export const wordmark = (tone: Tone, size: number) =>
  `<div style="display:flex;align-items:center;gap:${size * 0.25}px;font-size:${size * 0.55}px;font-weight:600;color:${INK[tone]}">${logo(size)}castle vision</div>`

export interface Move {
  from: string
  to: string
}

/** What is drawn on a board besides its pieces. */
export interface BoardMarks {
  /** Tinted squares, such as the last move's. */
  squares?: readonly string[]
  arrows?: readonly Move[]
}

export interface PlacedPiece {
  /** Colour and letter, such as `wK`. */
  name: string
  /** Column and row from the top left corner; between two squares while a piece moves. */
  x: number
  y: number
}

/** The pieces in the first field of a FEN. */
export const placedPieces = (fen: string): PlacedPiece[] =>
  (fen.split(' ')[0] ?? '').split('/').flatMap((rank, y) => {
    let x = 0
    return [...rank].flatMap((letter) => {
      if (/\d/.test(letter)) {
        x += Number(letter)
        return []
      }
      return [{ name: (letter === letter.toLowerCase() ? 'b' : 'w') + letter.toUpperCase(), x: x++, y }]
    })
  })

const cornerOf = (square: string) => ({ x: square.charCodeAt(0) - 97, y: 8 - Number(square[1]) })

/** An arrow from the middle of one square to the middle of another, in squares. */
function arrowPath({ from, to }: Move): string {
  const a = cornerOf(from)
  const b = cornerOf(to)
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const [dx, dy] = [(b.x - a.x) / length, (b.y - a.y) / length]
  const point = (along: number, across: number) =>
    `${a.x + 0.5 + dx * along - dy * across} ${a.y + 0.5 + dy * along + dx * across}`
  const [neck, tip] = [length - 0.42, length]
  return `<path d="M${point(0.3, 0.09)}L${point(neck, 0.09)}L${point(neck, 0.26)}L${point(tip, 0)}L${point(neck, -0.26)}L${point(neck, -0.09)}L${point(0.3, -0.09)}Z"/>`
}

/** An image rather than a background, so the films can wait until it is decoded. */
const wood = `<img src="${boardImage}" style="position:absolute;inset:0;width:100%;height:100%;display:block">`

/** A board seen from White's side. */
export function board(
  position: string | readonly PlacedPiece[],
  size: number,
  radius: number,
  { squares = [], arrows = [] }: BoardMarks = {},
): string {
  const square = size / 8
  const place = ({ x, y }: { x: number; y: number }) =>
    `position:absolute;left:${x * square}px;top:${y * square}px`
  const pieces = typeof position === 'string' ? placedPieces(position) : position
  const tints = squares.map(
    (name) =>
      `<div style="${place(cornerOf(name))};width:${square}px;height:${square}px;background:${BOARD_MARK};opacity:.5"></div>`,
  )
  const drawn =
    arrows.length === 0
      ? ''
      : `<svg viewBox="0 0 8 8" style="position:absolute;inset:0;width:100%;height:100%;fill:${BOARD_MARK};opacity:.92;filter:drop-shadow(0 0 ${square * 0.05}px #0009)">${arrows.map(arrowPath).join('')}</svg>`
  return `<div style="position:relative;width:${size}px;height:${size}px;border-radius:${radius}px;overflow:hidden">${wood}${tints.join('')}${pieces.map((piece) => pieceImage(piece.name, square, place(piece))).join('')}${drawn}</div>`
}

export const at = (css: string, content: string) => `<div style="position:absolute;${css}">${content}</div>`
export const centred = (css: string, content: string) =>
  at(`display:grid;place-items:center;text-align:center;${css}`, content)
export const heading = (text: string, size: number, tone: Tone) =>
  `<h1 style="font-size:${size}px;color:${INK[tone]}">${text}</h1>`

/** Instagram's grid cuts 34 px off each side of a post, so the board keeps clear of the edges. */
export const boardPost = (file: string, title: string, fen: string, tone: Tone): Picture => ({
  file,
  width: 1080,
  height: 1350,
  background: GROUND[tone],
  body:
    centred('left:90px;right:90px;top:0;height:330px', heading(title, 88, tone)) +
    at('left:60px;bottom:60px', board(fen, 960, 28)),
})

export const wordsPost = (file: string, title: string, piece: Piece, tone: Tone): Picture => ({
  file,
  width: 1080,
  height: 1350,
  background: GROUND[tone],
  body:
    centred('left:90px;right:90px;top:70px;height:480px', heading(title, 120, tone)) +
    at('left:190px;bottom:70px', largePiece(piece, 700, tone)),
})

/** The grid shows the middle 1080×1440 of a clip's cover, so everything stays inside it. */
export const reelCover = (file: string, title: string, piece: Piece, tone: Tone): Picture => ({
  file,
  width: 1080,
  height: 1920,
  background: GROUND[tone],
  body:
    centred('left:100px;right:100px;top:330px;height:480px', heading(title, 124, tone)) +
    at('left:190px;top:880px', largePiece(piece, 700, tone)),
})

/** YouTube lays the video's length over the bottom right corner, which falls on the board. */
export const thumbnail = (file: string, title: string, fen: string, tone: Tone): Picture => ({
  file,
  width: 1280,
  height: 720,
  background: GROUND[tone],
  body:
    at('right:0;top:0', board(fen, 720, 0)) +
    at('left:56px;top:60px;width:480px', heading(title, 108, tone)) +
    at('left:56px;bottom:56px', wordmark(tone, 70)),
})

/** A picture post that explains: a short heading, one plain sentence, and the board. */
export const stepPost = (
  file: string,
  title: string,
  text: string,
  fen: string,
  tone: Tone,
  marks?: BoardMarks,
): Picture => ({
  file,
  width: 1080,
  height: 1350,
  background: GROUND[tone],
  body:
    centred(
      'left:80px;right:80px;top:20px;height:290px;align-content:center;gap:20px',
      heading(title, 76, tone) +
        `<p style="font-size:42px;line-height:1.25;text-wrap:balance;color:${INK[tone]}">${text}</p>`,
    ) + at('left:60px;bottom:60px', board(fen, 960, 28, marks)),
})

/** A whole page of `width` by `height`, ready for Playwright's `setContent`. */
export const htmlPage = ({
  width,
  height,
  background,
  body,
}: Omit<Picture, 'file'>) => `<!DOCTYPE html><html><head><style>
  @font-face { font-family: Figtree; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 300 900 }
  * { box-sizing: border-box; margin: 0 }
  body { position: relative; width: ${width}px; height: ${height}px; overflow: hidden; background: ${background}; font-family: Figtree }
  h1 { font-weight: 750; letter-spacing: -.025em; line-height: 1.04; text-wrap: balance }
</style></head><body>${body}</body></html>`

/** Photographs each picture into `folder`, in the installed Edge. */
export async function savePictures(pictures: readonly Picture[], folder: string): Promise<void> {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const tab = await browser.newPage()
    for (const picture of pictures) {
      const path = join(folder, picture.file)
      await mkdir(dirname(path), { recursive: true })
      await tab.setViewportSize({ width: picture.width, height: picture.height })
      await tab.setContent(htmlPage(picture), { waitUntil: 'load' })
      await tab.evaluate('document.fonts.ready')
      await tab.screenshot({ path })
    }
  } finally {
    await browser.close()
  }
}
