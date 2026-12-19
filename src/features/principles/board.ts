import { FILES, RANKS, type Color, type Square } from '@/lib/chess/square'

/**
 * A plain reading of a FEN's placement for the opening rules: who stands where and which
 * squares each piece attacks. Attacks are geometric (pins and checks are ignored), which is what
 * "aims at the centre" and "is anything loose?" mean to a player, and it is fast enough for the
 * data scripts to ask it about hundreds of thousands of positions.
 */

export type PieceKind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'

export interface BoardPiece {
  kind: PieceKind
  color: Color
  square: Square
}

/** The usual piece values, in pawns; the king is never traded. */
export const PIECE_VALUES: Readonly<Record<PieceKind, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

/** The four centre squares, and the sixteen of the wider centre (c3 to f6). */
export const CENTRE: readonly Square[] = ['d4', 'e4', 'd5', 'e5']
export const WIDE_CENTRE: readonly Square[] = FILES.slice(2, 6).flatMap((file) =>
  RANKS.slice(2, 6).map((rank) => `${file}${rank}` as const),
)

const CENTRE_SET: ReadonlySet<Square> = new Set(CENTRE)
const WIDE_CENTRE_SET: ReadonlySet<Square> = new Set(WIDE_CENTRE)
export const isCentre = (square: Square): boolean => CENTRE_SET.has(square)
export const isWideCentre = (square: Square): boolean => WIDE_CENTRE_SET.has(square)

const indexOf = (square: Square): number => FILES.indexOf(square[0] as never) + 8 * (Number(square[1]) - 1)
const squareAt = (file: number, rank: number): Square => `${FILES[file]}${RANKS[rank]}` as Square

const KNIGHT_STEPS = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
] as const
const KING_STEPS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
] as const
const DIAGONALS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const
const LINES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

const onBoard = (file: number, rank: number) => file >= 0 && file < 8 && rank >= 0 && rank < 8

export interface Board {
  pieces: readonly BoardPiece[]
  at(square: Square): BoardPiece | undefined
  /** The squares the piece on `square` attacks (none if the square is empty). */
  reach(square: Square): Square[]
  /** The pieces of `by` that attack `square`. */
  attackers(square: Square, by: Color): BoardPiece[]
}

const PIECE_LETTERS = new Set(['p', 'n', 'b', 'r', 'q', 'k'])

/** Reads the placement field of `fen`. */
export function readPlacement(fen: string): Board {
  const cells: (BoardPiece | undefined)[] = Array.from({ length: 64 })
  const pieces: BoardPiece[] = []
  const rows = (fen.split(' ')[0] ?? '').split('/')
  rows.forEach((row, rowIndex) => {
    const rank = 7 - rowIndex
    let file = 0
    for (const char of row) {
      if (/\d/.test(char)) {
        file += Number(char)
        continue
      }
      const kind = char.toLowerCase()
      if (!PIECE_LETTERS.has(kind) || file > 7 || rank < 0)
        throw new SyntaxError(`Invalid FEN placement: ${fen}`)
      const piece: BoardPiece = {
        kind: kind as PieceKind,
        color: char === kind ? 'black' : 'white',
        square: squareAt(file, rank),
      }
      cells[file + 8 * rank] = piece
      pieces.push(piece)
      file += 1
    }
  })

  const at = (square: Square) => cells[indexOf(square)]

  const reach = (square: Square): Square[] => {
    const piece = at(square)
    if (!piece) return []
    const file = indexOf(square) % 8
    const rank = Math.floor(indexOf(square) / 8)
    const steps = (deltas: readonly (readonly [number, number])[]) =>
      deltas.flatMap(([df, dr]) => (onBoard(file + df, rank + dr) ? [squareAt(file + df, rank + dr)] : []))
    const rays = (deltas: readonly (readonly [number, number])[]) =>
      deltas.flatMap(([df, dr]) => {
        const seen: Square[] = []
        for (let f = file + df, r = rank + dr; onBoard(f, r); f += df, r += dr) {
          seen.push(squareAt(f, r))
          if (cells[f + 8 * r]) break
        }
        return seen
      })
    switch (piece.kind) {
      case 'p': {
        const forward = piece.color === 'white' ? 1 : -1
        return steps([
          [1, forward],
          [-1, forward],
        ])
      }
      case 'n':
        return steps(KNIGHT_STEPS)
      case 'k':
        return steps(KING_STEPS)
      case 'b':
        return rays(DIAGONALS)
      case 'r':
        return rays(LINES)
      case 'q':
        return rays([...DIAGONALS, ...LINES])
    }
  }

  const reachOf = new Map<Square, Square[]>()
  const cachedReach = (square: Square): Square[] => {
    let squares = reachOf.get(square)
    if (!squares) {
      squares = reach(square)
      reachOf.set(square, squares)
    }
    return squares
  }

  return {
    pieces,
    at,
    reach: cachedReach,
    attackers: (square, by) =>
      pieces.filter((piece) => piece.color === by && cachedReach(piece.square).includes(square)),
  }
}

/**
 * Whether `piece` can be won as things stand: attacked and either not defended at all, or
 * attacked by something worth less. The king is never "loose"; that is check.
 */
export function isHanging(board: Board, piece: BoardPiece): boolean {
  if (piece.kind === 'k') return false
  const enemy = piece.color === 'white' ? 'black' : 'white'
  const attackers = board.attackers(piece.square, enemy)
  if (attackers.length === 0) return false
  if (board.attackers(piece.square, piece.color).length === 0) return true
  return attackers.some((attacker) => PIECE_VALUES[attacker.kind] < PIECE_VALUES[piece.kind])
}

/** `color`'s knights, bishops, rooks and queen that are hanging (see {@link isHanging}). */
export const hangingPieces = (board: Board, color: Color): BoardPiece[] =>
  board.pieces.filter((piece) => piece.color === color && piece.kind !== 'p' && isHanging(board, piece))

/** `color`'s pieces (not pawns or the king) that no piece of its own defends: "loose pieces drop off". */
export const loosePieces = (board: Board, color: Color): BoardPiece[] =>
  board.pieces.filter(
    (piece) =>
      piece.color === color &&
      piece.kind !== 'p' &&
      piece.kind !== 'k' &&
      board.attackers(piece.square, color).length === 0,
  )

/** The squares each side's knights and bishops start on. */
export const MINOR_HOMES: Readonly<Record<Color, readonly Square[]>> = {
  white: ['b1', 'g1', 'c1', 'f1'],
  black: ['b8', 'g8', 'c8', 'f8'],
}

/** Home squares of every piece but pawns, by colour and kind. */
export const HOME_SQUARES: Readonly<
  Record<Color, Readonly<Record<'n' | 'b' | 'r' | 'q' | 'k', readonly Square[]>>>
> = {
  white: { n: ['b1', 'g1'], b: ['c1', 'f1'], r: ['a1', 'h1'], q: ['d1'], k: ['e1'] },
  black: { n: ['b8', 'g8'], b: ['c8', 'f8'], r: ['a8', 'h8'], q: ['d8'], k: ['e8'] },
}

/** Whether `piece` stands where it started the game (for pieces, not pawns). */
export const isAtHome = (piece: BoardPiece): boolean =>
  piece.kind !== 'p' && HOME_SQUARES[piece.color][piece.kind].includes(piece.square)

/** `color`'s knights and bishops still on their starting squares. */
export const minorsAtHome = (board: Board, color: Color): BoardPiece[] =>
  board.pieces.filter(
    (piece) => piece.color === color && (piece.kind === 'n' || piece.kind === 'b') && isAtHome(piece),
  )
