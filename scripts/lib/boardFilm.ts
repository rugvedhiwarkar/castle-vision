/**
 * Films made of a board, a heading and Viktor's recorded words, with no app on screen: a list of
 * shots, each a moment and what is on screen from then on. Pieces glide between two shots whose
 * positions differ. Everything here is pure; scripts/build-board-videos.ts draws the frames.
 */
import { Chess } from 'chess.js'
import type { Caption } from './captions.ts'
import { placedPieces, type BoardMarks, type PlacedPiece } from './socialArt.ts'

export const FPS = 30
/** How long a piece takes to glide to its new square, in frames. */
const GLIDE_FRAMES = 9

export interface Shot extends BoardMarks {
  /** Seconds from the start of the film. */
  at: number
  /** Null for the end card. */
  fen: string | null
  title: string
  text?: string
  /** Set when the position is another one, rather than the next move: the board changes at once. */
  cut?: boolean
}

/** One picture of the film, shown for a number of frames. */
export interface FilmFrame {
  shot: Shot
  pieces: PlacedPiece[]
  frames: number
}

const same = (a: PlacedPiece) => (b: PlacedPiece) => a.name === b.name && a.x === b.x && a.y === b.y

/**
 * The pieces part of the way (`t`, 0 to 1) from one position to the next: a piece that left its
 * square is matched with the nearest new one of its kind, and one being taken stays until the end.
 */
export function glide(from: string, to: string, t: number): PlacedPiece[] {
  if (t >= 1) return placedPieces(to)
  const before = placedPieces(from)
  const after = placedPieces(to)
  const still = before.filter((piece) => after.some(same(piece)))
  const left = before.filter((piece) => !after.some(same(piece)))
  const moving: PlacedPiece[] = []
  for (const target of after.filter((piece) => !before.some(same(piece)))) {
    const [origin] = left
      .filter((piece) => piece.name === target.name)
      .toSorted(
        (a, b) => Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y),
      )
    if (!origin) continue
    left.splice(left.indexOf(origin), 1)
    moving.push({
      name: target.name,
      x: origin.x + (target.x - origin.x) * t,
      y: origin.y + (target.y - origin.y) * t,
    })
  }
  // Drawn last, so the piece that moves passes over the others.
  return [...still, ...left, ...moving]
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/** The film's pictures in order, from its shots; together they last `seconds`. */
export function filmFrames(shots: readonly Shot[], seconds: number): FilmFrame[] {
  const sorted = shots.toSorted((a, b) => a.at - b.at)
  const end = Math.round(seconds * FPS)
  const out: FilmFrame[] = []
  for (const [index, shot] of sorted.entries()) {
    const start = index === 0 ? 0 : Math.round(shot.at * FPS)
    const next = sorted[index + 1]
    const total = (next ? Math.min(end, Math.round(next.at * FPS)) : end) - start
    if (total <= 0) continue
    const before = sorted[index - 1]
    const from = !shot.cut && before?.fen && shot.fen && before.fen !== shot.fen ? before.fen : null
    const glides = from ? Math.min(GLIDE_FRAMES, total - 1) : 0
    for (let frame = 1; frame <= glides; frame += 1)
      out.push({
        shot,
        pieces: glide(from ?? '', shot.fen ?? '', easeInOut(frame / (glides + 1))),
        frames: 1,
      })
    out.push({ shot, pieces: shot.fen ? placedPieces(shot.fen) : [], frames: total - glides })
  }
  return out
}

/** The positions after each of `moves` (SAN, separated by spaces), with the squares of each move. */
export function playedMoves(fen: string, moves: string): { fen: string; squares: string[] }[] {
  const game = new Chess(fen)
  return moves.split(' ').map((san) => {
    const { from, to } = game.move(san)
    return { fen: game.fen(), squares: [from, to] }
  })
}

/**
 * When `phrase` is spoken, from the narration's timed captions (./captions.ts): by its place in
 * the caption it starts in, so it follows the pauses found in the recording.
 */
export function cueSeconds(captions: readonly Caption[], phrase: string): number {
  const index = captions
    .map(({ text }) => text)
    .join(' ')
    .indexOf(phrase)
  if (index < 0) throw new Error(`"${phrase}" is not in the narration`)
  let offset = 0
  for (const { start, end, text } of captions) {
    if (index < offset + text.length) return start + ((end - start) * (index - offset)) / text.length
    offset += text.length + 1
  }
  return captions.at(-1)?.end ?? 0
}
