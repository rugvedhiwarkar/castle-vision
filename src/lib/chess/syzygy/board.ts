import { BLACK_BIT, PIECE_CODES } from './encoding'

/**
 * A minimal mutable board for the tablebase search. Probing a position plays and takes back
 * hundreds of moves, which chess.js does about thirty times slower; with at most a handful of
 * pieces and no castling, a square array and plain move generation are all that is needed.
 * Squares run a1 = 0 to h8 = 63; pieces use the table codes (white 1–6, black + 8).
 */

export interface Board {
  squares: Int8Array
  whiteToMove: boolean
  /** The square a pawn may capture onto en passant, or -1. */
  enPassant: number
}

export interface BoardMove {
  from: number
  to: number
  piece: number
  /** The captured piece's code, or 0. */
  captured: number
  /** The promotion piece's code (with colour), or 0. */
  promotion: number
  enPassant: boolean
}

const { P, N, B, R, Q, K } = PIECE_CODES
const FILES = 'abcdefgh'
const PROMOTION_LETTERS: Record<number, string> = { [Q]: 'q', [R]: 'r', [B]: 'b', [N]: 'n' }
const LETTERS: Record<string, number> = { p: P, n: N, b: B, r: R, q: Q, k: K }

const colourOf = (code: number): 'white' | 'black' => (code & BLACK_BIT ? 'black' : 'white')
const typeOf = (code: number): number => code & 7
const fileOf = (square: number) => square & 7
const rankOf = (square: number) => square >> 3

type Step = readonly [number, number]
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
const BISHOP_STEPS: readonly Step[] = [
  [1, 1],
  [1, -1],
  [-1, -1],
  [-1, 1],
]
const ROOK_STEPS: readonly Step[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]
const KING_STEPS = [...BISHOP_STEPS, ...ROOK_STEPS]

const step = (square: number, [df, dr]: Step): number => {
  const file = fileOf(square) + df
  const rank = rankOf(square) + dr
  return file < 0 || file > 7 || rank < 0 || rank > 7 ? -1 : rank * 8 + file
}

/** Precomputed destination lists, per square. */
const jumps = (steps: readonly Step[]) =>
  Array.from({ length: 64 }, (_, square) => steps.map((s) => step(square, s)).filter((target) => target >= 0))
const rays = (steps: readonly Step[]) =>
  Array.from({ length: 64 }, (_, square) =>
    steps.map((s) => {
      const ray: number[] = []
      for (let target = step(square, s); target >= 0; target = step(target, s)) ray.push(target)
      return ray
    }),
  )
const KNIGHT_JUMPS = jumps(KNIGHT_STEPS)
const KING_JUMPS = jumps(KING_STEPS)
const BISHOP_RAYS = rays(BISHOP_STEPS)
const ROOK_RAYS = rays(ROOK_STEPS)

export const squareName = (square: number): string => `${FILES.charAt(fileOf(square))}${rankOf(square) + 1}`
const squareIndex = (name: string): number => FILES.indexOf(name.charAt(0)) + 8 * (Number(name.charAt(1)) - 1)

export function boardFromFen(fen: string): Board {
  const [placement = '', turn = 'w', , enPassant = '-'] = fen.split(' ')
  const squares = new Int8Array(64)
  for (const [row, text] of placement.split('/').entries()) {
    let file = 0
    for (const char of text) {
      if (/\d/.test(char)) {
        file += Number(char)
        continue
      }
      const code = LETTERS[char.toLowerCase()] ?? 0
      squares[(7 - row) * 8 + file++] = code + (char === char.toLowerCase() ? BLACK_BIT : 0)
    }
  }
  return { squares, whiteToMove: turn === 'w', enPassant: enPassant === '-' ? -1 : squareIndex(enPassant) }
}

/** Identifies the position for caching: pieces, side to move and en-passant square. */
export function boardKey(board: Board): string {
  let key = board.whiteToMove ? 'w' : 'b'
  for (let square = 0; square < 64; square++) {
    const code = board.squares[square]
    if (code) key += `${square}:${code},`
  }
  return board.enPassant >= 0 ? `${key}e${board.enPassant}` : key
}

/** Whether `square` is attacked by the side whose pieces have colour bit `by`. */
function isAttacked(squares: Int8Array, square: number, by: number): boolean {
  for (const from of KNIGHT_JUMPS[square] ?? []) if (squares[from] === (N | by)) return true
  for (const from of KING_JUMPS[square] ?? []) if (squares[from] === (K | by)) return true
  // A white pawn attacks upwards, so it stands one rank below the attacked square.
  const pawnRank = by ? 1 : -1
  for (const df of [-1, 1]) {
    const from = step(square, [df, pawnRank])
    if (from >= 0 && squares[from] === (P | by)) return true
  }
  for (const [list, slider] of [
    [BISHOP_RAYS, B],
    [ROOK_RAYS, R],
  ] as const) {
    for (const ray of list[square] ?? []) {
      for (const from of ray) {
        const code = squares[from] ?? 0
        if (!code) continue
        if (code === (slider | by) || code === (Q | by)) return true
        break
      }
    }
  }
  return false
}

const kingSquare = (squares: Int8Array, colour: number): number => squares.indexOf(K | colour)

export function inCheck(board: Board): boolean {
  const colour = board.whiteToMove ? 0 : BLACK_BIT
  return isAttacked(board.squares, kingSquare(board.squares, colour), colour ^ BLACK_BIT)
}

function pseudoMoves(board: Board): BoardMove[] {
  const { squares } = board
  const colour = board.whiteToMove ? 0 : BLACK_BIT
  const moves: BoardMove[] = []
  const add = (from: number, to: number, piece: number, extra?: Partial<BoardMove>) =>
    moves.push({ from, to, piece, captured: squares[to] ?? 0, promotion: 0, enPassant: false, ...extra })
  const target = (to: number) => {
    const code = squares[to] ?? 0
    return code === 0 || (code & BLACK_BIT) !== colour
  }

  for (let from = 0; from < 64; from++) {
    const piece = squares[from] ?? 0
    if (!piece || (piece & BLACK_BIT) !== colour) continue
    const type = typeOf(piece)
    if (type === P) {
      const forward = board.whiteToMove ? 8 : -8
      const lastRank = board.whiteToMove ? 7 : 0
      const pawnTo = (to: number, captured: number, enPassant = false) => {
        if (rankOf(to) === lastRank) {
          for (const promoted of [Q, R, B, N])
            add(from, to, piece, { captured, promotion: promoted | colour })
        } else add(from, to, piece, { captured, enPassant })
      }
      const one = from + forward
      if (!squares[one]) {
        pawnTo(one, 0)
        const startRank = board.whiteToMove ? 1 : 6
        if (rankOf(from) === startRank && !squares[one + forward]) add(from, one + forward, piece)
      }
      for (const df of [-1, 1]) {
        const to = step(from, [df, board.whiteToMove ? 1 : -1])
        if (to < 0) continue
        const code = squares[to] ?? 0
        if (code && (code & BLACK_BIT) !== colour) pawnTo(to, code)
        else if (to === board.enPassant) pawnTo(to, P | (colour ^ BLACK_BIT), true)
      }
    } else if (type === N || type === K) {
      for (const to of (type === N ? KNIGHT_JUMPS : KING_JUMPS)[from] ?? [])
        if (target(to)) add(from, to, piece)
    } else {
      const directions = [
        ...(type !== R ? (BISHOP_RAYS[from] ?? []) : []),
        ...(type !== B ? (ROOK_RAYS[from] ?? []) : []),
      ]
      for (const ray of directions) {
        for (const to of ray) {
          if (target(to)) add(from, to, piece)
          if (squares[to]) break
        }
      }
    }
  }
  return moves
}

export interface Undo {
  enPassant: number
}

export function makeMove(board: Board, move: BoardMove): Undo {
  const undo = { enPassant: board.enPassant }
  const { squares } = board
  squares[move.from] = 0
  squares[move.to] = move.promotion || move.piece
  if (move.enPassant) squares[move.to + (board.whiteToMove ? -8 : 8)] = 0
  const double = typeOf(move.piece) === P && Math.abs(move.to - move.from) === 16
  board.enPassant = double ? (move.from + move.to) / 2 : -1
  board.whiteToMove = !board.whiteToMove
  return undo
}

export function unmakeMove(board: Board, move: BoardMove, undo: Undo): void {
  board.whiteToMove = !board.whiteToMove
  board.enPassant = undo.enPassant
  const { squares } = board
  squares[move.from] = move.piece
  if (move.enPassant) {
    squares[move.to] = 0
    squares[move.to + (board.whiteToMove ? -8 : 8)] = move.captured
  } else squares[move.to] = move.captured
}

/** Legal moves: the pseudo-legal ones that do not leave the mover's king in check. */
export function legalMoves(board: Board): BoardMove[] {
  const colour = board.whiteToMove ? 0 : BLACK_BIT
  return pseudoMoves(board).filter((move) => {
    const undo = makeMove(board, move)
    const safe = !isAttacked(board.squares, kingSquare(board.squares, colour), colour ^ BLACK_BIT)
    unmakeMove(board, move, undo)
    return safe
  })
}

export const moveUci = (move: BoardMove): string =>
  `${squareName(move.from)}${squareName(move.to)}${move.promotion ? PROMOTION_LETTERS[typeOf(move.promotion)] : ''}`

/** The pieces on the board as `[square, code]` pairs, and each side's letters. */
export function boardPieces(board: Board): {
  pieces: { square: number; code: number }[]
  white: string
  black: string
} {
  const pieces: { square: number; code: number }[] = []
  let white = ''
  let black = ''
  for (let square = 0; square < 64; square++) {
    const code = board.squares[square] ?? 0
    if (!code) continue
    pieces.push({ square, code })
    const letter = 'PNBRQK'.charAt(typeOf(code) - 1)
    if (colourOf(code) === 'white') white += letter
    else black += letter
  }
  return { pieces, white, black }
}
