import type { PieceType } from './position'
import { FILES, RANKS, SQUARES, opposite, squareAt, type Color, type Square } from './square'

/**
 * Piece moves on boards that need not be real chess positions: a lone rook, a knight among
 * pawns, no kings at all. chess.js refuses such boards, and the first lessons of the beginners'
 * course need them (docs/plans/beginner-course.md, "New app features"). Only how each piece
 * moves and captures is modelled: there is no turn, no check, no castling and no en passant,
 * except that a king never steps onto a square the other side attacks.
 */

export interface BoardPiece {
  type: PieceType
  color: Color
}

export type PieceBoard = ReadonlyMap<Square, BoardPiece>

const LETTERS: Readonly<Record<PieceType, string>> = { p: 'p', n: 'n', b: 'b', r: 'r', q: 'q', k: 'k' }
const TYPES: ReadonlyMap<string, PieceType> = new Map(
  Object.entries(LETTERS).map(([type, letter]) => [letter, type as PieceType]),
)

/** Reads the placement field of a FEN (a full FEN works too: the rest is ignored). */
export function parsePlacement(fen: string): PieceBoard {
  const placement = fen.split(' ')[0] ?? ''
  const rows = placement.split('/')
  if (rows.length !== 8) throw new SyntaxError(`Not a board: ${fen}`)
  const board = new Map<Square, BoardPiece>()
  rows.forEach((row, index) => {
    const rank = 7 - index
    let file = 0
    for (const char of row) {
      if (/[1-8]/.test(char)) {
        file += Number(char)
        continue
      }
      const type = TYPES.get(char.toLowerCase())
      const square = squareAt(file, rank)
      if (!type || !square) throw new SyntaxError(`Not a board: ${fen}`)
      board.set(square, { type, color: char === char.toLowerCase() ? 'black' : 'white' })
      file += 1
    }
    if (file !== 8) throw new SyntaxError(`Not a board: ${fen}`)
  })
  return board
}

/** The placement field of a FEN for `board`. */
export function toPlacement(board: PieceBoard): string {
  return RANKS.toReversed()
    .map((rank) => {
      let row = ''
      let empty = 0
      for (const file of FILES) {
        const piece = board.get(`${file}${rank}`)
        if (!piece) {
          empty += 1
          continue
        }
        if (empty > 0) row += String(empty)
        empty = 0
        const letter = LETTERS[piece.type]
        row += piece.color === 'white' ? letter.toUpperCase() : letter
      }
      return empty > 0 ? row + String(empty) : row
    })
    .join('/')
}

const coords = (square: Square): [number, number] => [
  FILES.indexOf(square[0] as (typeof FILES)[number]),
  RANKS.indexOf(square[1] as (typeof RANKS)[number]),
]

type Step = readonly [number, number]

const ROOK_STEPS: readonly Step[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
const BISHOP_STEPS: readonly Step[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]
const KING_STEPS: readonly Step[] = [...ROOK_STEPS, ...BISHOP_STEPS]
const KNIGHT_STEPS: readonly Step[] = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
]

const forward = (color: Color): number => (color === 'white' ? 1 : -1)

/** The squares a piece on `from` could take something on: for a pawn, its two diagonals. */
export function attackedSquares(board: PieceBoard, from: Square): Square[] {
  const piece = board.get(from)
  if (!piece) return []
  const [file, rank] = coords(from)
  const jumps = (steps: readonly Step[]): Square[] =>
    steps.flatMap(([df, dr]) => squareAt(file + df, rank + dr) ?? [])
  const slides = (steps: readonly Step[]): Square[] =>
    steps.flatMap(([df, dr]) => {
      const line: Square[] = []
      for (let distance = 1; ; distance += 1) {
        const square = squareAt(file + df * distance, rank + dr * distance)
        if (!square) break
        line.push(square)
        if (board.has(square)) break
      }
      return line
    })
  switch (piece.type) {
    case 'p':
      return jumps([
        [1, forward(piece.color)],
        [-1, forward(piece.color)],
      ])
    case 'n':
      return jumps(KNIGHT_STEPS)
    case 'k':
      return jumps(KING_STEPS)
    case 'b':
      return slides(BISHOP_STEPS)
    case 'r':
      return slides(ROOK_STEPS)
    case 'q':
      return slides(KING_STEPS)
  }
}

/** Whether any of `by`'s pieces attacks `square`. */
export function isAttacked(board: PieceBoard, square: Square, by: Color): boolean {
  return [...board].some(
    ([from, piece]) => piece.color === by && attackedSquares(board, from).includes(square),
  )
}

/** Where the piece on `from` may go: empty squares and the other side's pieces in its reach. */
export function pieceDestinations(board: PieceBoard, from: Square): Square[] {
  const piece = board.get(from)
  if (!piece) return []
  if (piece.type === 'p') {
    const [file, rank] = coords(from)
    const step = forward(piece.color)
    const pushes: Square[] = []
    const one = squareAt(file, rank + step)
    if (one && !board.has(one)) {
      pushes.push(one)
      const home = piece.color === 'white' ? 1 : 6
      const two = squareAt(file, rank + 2 * step)
      if (rank === home && two && !board.has(two)) pushes.push(two)
    }
    const captures = attackedSquares(board, from).filter(
      (square) => board.get(square)?.color === opposite(piece.color),
    )
    return [...pushes, ...captures]
  }
  const reach = attackedSquares(board, from).filter((square) => board.get(square)?.color !== piece.color)
  if (piece.type !== 'k') return reach
  // A king never walks into an attack; the square is judged with the king already gone from `from`.
  return reach.filter((square) => {
    const after = new Map(board)
    after.delete(from)
    after.set(square, piece)
    return !isAttacked(after, square, opposite(piece.color))
  })
}

/** Every piece of `color` with somewhere to go, and where: the board's `dests`. */
export function boardDestinations(board: PieceBoard, color: Color): Map<Square, Square[]> {
  const dests = new Map<Square, Square[]>()
  for (const [from, piece] of board) {
    if (piece.color !== color) continue
    const to = pieceDestinations(board, from)
    if (to.length > 0) dests.set(from, to)
  }
  return dests
}

/** `board` after the piece on `from` goes to `to`; a pawn reaching the far end becomes a queen. */
export function movePiece(board: PieceBoard, from: Square, to: Square): PieceBoard {
  const piece = board.get(from)
  if (!piece) return board
  const after = new Map(board)
  after.delete(from)
  const lastRank = piece.color === 'white' ? '8' : '1'
  after.set(to, piece.type === 'p' && to[1] === lastRank ? { type: 'q', color: piece.color } : piece)
  return after
}

/** The squares of `color`'s pieces. */
export const squaresOf = (board: PieceBoard, color: Color): Square[] =>
  SQUARES.filter((square) => board.get(square)?.color === color)
