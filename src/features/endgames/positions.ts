import { Chess } from 'chess.js'
import type { Wdl } from '@/lib/chess/syzygy/probe'
import { pick, type Rng } from '@/lib/random'
import type { Ending, PositionSource } from './catalogue'

/**
 * Starting positions for play-outs and drills. A random source places the pieces, keeps the
 * legal placements, and asks `measure` what the side to move can achieve; a position is kept
 * when it has the result, the difficulty and the traps the ending asks for.
 */

/** What the tablebase says about a position, for the side to move. */
export interface Assessment {
  wdl: Wdl
  /** For a win, plies to mate where known, else to the next capture or pawn move. */
  plies: number | null
  /** Legal moves that keep the result. */
  goodMoves: number
}

/** Assesses a position, or `null` when it cannot be. */
export type Measure = (fen: string) => Promise<Assessment | null>

type RandomSource = Extract<PositionSource, { kind: 'random' }>

/** Placements tried before giving up; a band hit by fewer than one in this many is a bug. */
const MAX_TRIES = 3_000

const fileOf = (square: number) => square % 8
const rankOf = (square: number) => Math.floor(square / 8)
const distance = (a: number, b: number) =>
  Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)))

/** Whether a pawn may stand on `square` for `files` and `ranks` (ranks 2–7 always). */
function pawnSquare(
  square: number,
  files: RandomSource['pawnFiles'],
  [lowest, highest]: readonly [number, number] = [2, 7],
): boolean {
  const rank = rankOf(square) + 1
  if (rank < Math.max(2, lowest) || rank > Math.min(7, highest)) return false
  const rook = fileOf(square) === 0 || fileOf(square) === 7
  return files === 'rook' ? rook : files === 'not-rook' ? !rook : true
}

function toFen(squares: ReadonlyMap<number, string>, toMove: 'w' | 'b'): string {
  const rows: string[] = []
  for (let rank = 7; rank >= 0; rank--) {
    let row = ''
    let empty = 0
    for (let file = 0; file < 8; file++) {
      const piece = squares.get(rank * 8 + file)
      if (!piece) {
        empty++
        continue
      }
      if (empty) row += String(empty)
      empty = 0
      row += piece
    }
    rows.push(empty ? `${row}${empty}` : row)
  }
  return `${rows.join('/')} ${toMove} - - 0 1`
}

/** Kings apart and the side not to move not in check. */
function isLegal(fen: string): boolean {
  try {
    const [placement = '', toMove = 'w'] = fen.split(' ')
    return !new Chess(`${placement} ${toMove === 'w' ? 'b' : 'w'} - - 0 1`).inCheck()
  } catch {
    return false
  }
}

/**
 * A random legal placement: the kings, White's `pieces` and Black's `blackPieces` (letters
 * besides the king, e.g. `RP`), with `toMove` to play.
 */
export function randomPlacement(
  pieces: string,
  rng: Rng,
  { blackPieces = '', toMove = 'white', pawnFiles, pawnRanks }: Partial<RandomSource> = {},
): string {
  for (;;) {
    const squares = new Map<number, string>()
    for (const piece of ['K', 'k', ...pieces, ...blackPieces.toLowerCase()]) {
      const pawn = piece.toLowerCase() === 'p'
      const free = (square: number) =>
        !squares.has(square) && (!pawn || pawnSquare(square, pawnFiles, pawnRanks))
      let square = Math.floor(rng() * 64)
      while (!free(square)) square = Math.floor(rng() * 64)
      squares.set(square, piece)
    }
    const fen = toFen(squares, toMove === 'white' ? 'w' : 'b')
    if (isLegal(fen)) return fen
  }
}

/** Whether some legal move in `fen` stalemates the opponent. */
export function hasStalemateMove(fen: string): boolean {
  const chess = new Chess(fen)
  return chess.moves({ verbose: true }).some((move) => {
    chess.move(move)
    const stalemate = chess.isStalemate()
    chess.undo()
    return stalemate
  })
}

const squareIndex = (square: string) => (Number(square.charAt(1)) - 1) * 8 + square.charCodeAt(0) - 97

/** The distance from White's king to the nearest pawn of either side, in king moves. */
export function whiteKingToPawn(fen: string): number {
  const pieces = new Chess(fen).board().flat()
  const king = pieces.find((piece) => piece?.type === 'k' && piece.color === 'w')
  const pawns = pieces.flatMap((piece) => (piece?.type === 'p' ? [piece.square] : []))
  if (!king || pawns.length === 0) return 0
  return Math.min(...pawns.map((pawn) => distance(squareIndex(king.square), squareIndex(pawn))))
}

/** Whether a placement can suit `source` before the tables are asked: the attacking king's distance. */
export function placementFits(source: RandomSource, fen: string): boolean {
  return source.kingFarFromPawn === undefined || whiteKingToPawn(fen) >= source.kingFarFromPawn
}

/** Whether a random placement suits `source`: result, difficulty, traps and the attacking king's distance. */
export function accepts(source: RandomSource, fen: string, assessment: Assessment): boolean {
  const wanted = source.result === 'draw' ? 0 : 2
  if (assessment.wdl !== wanted) return false
  if (wanted === 2) {
    const { plies } = assessment
    if (source.minPlies !== undefined && (plies === null || plies < source.minPlies)) return false
    if (source.maxPlies !== undefined && (plies === null || plies > source.maxPlies)) return false
  }
  if (source.maxGood !== undefined && assessment.goodMoves > source.maxGood) return false
  if (!placementFits(source, fen)) return false
  return source.trap !== 'stalemate' || hasStalemateMove(fen)
}

export class NoPositionError extends Error {
  override name = 'NoPositionError'
}

/** A starting position for `ending`; for fixed positions, one at random (but not `previous` when there is a choice). */
export async function startingPosition(
  ending: Ending,
  rng: Rng,
  measure: Measure,
  previous?: string,
): Promise<string> {
  const { source } = ending
  if (source.kind === 'fixed') {
    const choices = source.fens.length > 1 ? source.fens.filter((fen) => fen !== previous) : source.fens
    return pick(choices, rng)
  }
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    const fen = randomPlacement(source.pieces, rng, source)
    // Most placements of some endings fail the cheap checks; the tables are asked only about the rest.
    if (!placementFits(source, fen)) continue
    // Placements are tried one after another: each needs the tables, and most are rejected.
    // oxlint-disable-next-line no-await-in-loop
    const assessment = await measure(fen)
    if (assessment && accepts(source, fen, assessment)) return fen
  }
  throw new NoPositionError(`No ${ending.id} position in ${MAX_TRIES} tries`)
}
