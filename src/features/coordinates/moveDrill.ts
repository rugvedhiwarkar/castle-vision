import { attackersOf, isInCheck, legalDestinations, sansFrom, type PieceType } from '@/lib/chess/position'
import {
  FILES,
  opposite,
  RANKS,
  SQUARES,
  squareAt,
  type Color,
  type File,
  type Rank,
  type Square,
} from '@/lib/chess/square'
import { loadPuzzlePool, type PuzzlePool } from '@/features/tactics/puzzlePool'
import { pick, type Rng } from '@/lib/random'

/** Positions from real games, by the side to move. */
export type RealPositions = Readonly<Record<Color, readonly string[]>>

export function realPositions({ puzzles }: Pick<PuzzlePool, 'puzzles'>): RealPositions {
  const fens = puzzles.map(({ fen }) => fen)
  return {
    white: fens.filter((fen) => fen.split(' ')[1] === 'w'),
    black: fens.filter((fen) => fen.split(' ')[1] === 'b'),
  }
}

let loading: Promise<RealPositions> | undefined

/** The puzzle collection's positions, read once however many rounds use them. */
export function loadRealPositions(): Promise<RealPositions> {
  loading ??= loadPuzzlePool()
    .then(realPositions)
    .catch((error: unknown) => {
      loading = undefined
      throw error
    })
  return loading
}

/** A position and the move to play in it, written as it would be in a book. */
export interface DrillMove {
  fen: string
  from: Square
  to: Square
  san: string
  dests: ReadonlyMap<Square, readonly Square[]>
}

interface Placed {
  type: PieceType
  color: Color
}

type Step = readonly [file: number, rank: number]

const MOVERS: readonly PieceType[] = ['n', 'n', 'n', 'b', 'b', 'r', 'r', 'q', 'k', 'p', 'p']
const CAPTURED: readonly PieceType[] = ['p', 'p', 'p', 'n', 'b', 'r', 'q']
const EXTRAS: readonly PieceType[] = ['p', 'p', 'p', 'n', 'n', 'b', 'r']
const CAPTURE_SHARE = 0.45
const MAX_EXTRAS_PER_SIDE = 3
const MAX_TRIES = 400
/** Most squares turn up within a few positions; rare ones fall back to a built position. */
const REAL_POSITION_TRIES = 40

const DIAGONALS: readonly Step[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]
const LINES: readonly Step[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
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

export const fileOf = (square: Square): number => FILES.indexOf(square.charAt(0) as File)
export const rankOf = (square: Square): number => RANKS.indexOf(square.charAt(1) as Rank)
const isBackRank = (rank: number): boolean => rank === 0 || rank === 7

const onBoard = (squares: readonly (Square | null)[]): Square[] =>
  squares.filter((square): square is Square => square !== null)

const stepsFrom = (target: Square, steps: readonly Step[]): Square[] =>
  onBoard(steps.map(([file, rank]) => squareAt(fileOf(target) + file, rankOf(target) + rank)))

const raysFrom = (target: Square, directions: readonly Step[]): Square[] =>
  onBoard(
    directions.flatMap(([file, rank]) =>
      RANKS.map((_, index) =>
        squareAt(fileOf(target) + file * (index + 1), rankOf(target) + rank * (index + 1)),
      ),
    ),
  )

export const knightSquares = (square: Square): Square[] => stepsFrom(square, KNIGHT_STEPS)
export const diagonalSquares = (square: Square): Square[] => raysFrom(square, DIAGONALS)

/** Where a pawn of `color` can come from to reach `target`, never promoting. */
function pawnOrigins(target: Square, color: Color, capture: boolean): Square[] {
  const forward = color === 'white' ? 1 : -1
  const file = fileOf(target)
  const rank = rankOf(target)
  if (rank === (color === 'white' ? 7 : 0)) return []
  const behind = rank - forward
  if (capture) return onBoard([squareAt(file - 1, behind), squareAt(file + 1, behind)])
  const doubleStep = rank === (color === 'white' ? 3 : 4) ? [squareAt(file, rank - 2 * forward)] : []
  return onBoard([squareAt(file, behind), ...doubleStep])
}

function origins(piece: PieceType, target: Square, color: Color, capture: boolean): Square[] {
  const squares = {
    n: () => knightSquares(target),
    k: () => stepsFrom(target, [...DIAGONALS, ...LINES]),
    b: () => diagonalSquares(target),
    r: () => raysFrom(target, LINES),
    q: () => raysFrom(target, [...DIAGONALS, ...LINES]),
    p: () => pawnOrigins(target, color, capture),
  }[piece]()
  return piece === 'p' ? squares.filter((square) => !isBackRank(rankOf(square))) : squares
}

function placementFen(board: ReadonlyMap<Square, Placed>): string {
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
        row += piece.color === 'white' ? piece.type.toUpperCase() : piece.type
      }
      return empty > 0 ? row + String(empty) : row
    })
    .join('/')
}

/** Puts a piece on a random free square; `target` stays free unless a capture put a piece there. */
function placeRandomly(board: Map<Square, Placed>, piece: Placed, target: Square, rng: Rng): Square | null {
  const free = SQUARES.filter(
    (square) =>
      square !== target && !board.has(square) && !(piece.type === 'p' && isBackRank(rankOf(square))),
  )
  if (free.length === 0) return null
  const square = pick(free, rng)
  board.set(square, piece)
  return square
}

function tryPosition(target: Square, color: Color, withExtras: boolean, rng: Rng): DrillMove | null {
  const enemy = opposite(color)
  const piece = pick(MOVERS, rng)
  const capture = rng() < CAPTURE_SHARE
  const candidates = origins(piece, target, color, capture)
  if (candidates.length === 0) return null
  const from = pick(candidates, rng)

  const board = new Map<Square, Placed>([[from, { type: piece, color }]])
  if (capture) {
    const captured = pick(CAPTURED, rng)
    board.set(target, { type: captured === 'p' && isBackRank(rankOf(target)) ? 'n' : captured, color: enemy })
  }
  if (piece !== 'k') placeRandomly(board, { type: 'k', color }, target, rng)
  const enemyKing = placeRandomly(board, { type: 'k', color: enemy }, target, rng)
  if (!enemyKing) return null
  if (withExtras) {
    for (const side of [color, enemy]) {
      const count = Math.floor(rng() * (MAX_EXTRAS_PER_SIDE + 1))
      for (let index = 0; index < count; index += 1) {
        placeRandomly(board, { type: pick(EXTRAS, rng), color: side }, target, rng)
      }
    }
  }

  const fen = `${placementFen(board)} ${color === 'white' ? 'w' : 'b'} - - 0 1`
  // Neither king may start in check: one would be illegal, the other would dictate the move.
  if (attackersOf(fen, enemyKing, color).length > 0 || isInCheck(fen)) return null
  const san = sansFrom(fen, [{ from, to: target }])[0]
  return san ? { fen, from, to: target, san, dests: legalDestinations(fen) } : null
}

function fromRealPosition(target: Square, positions: readonly string[], rng: Rng): DrillMove | null {
  if (positions.length === 0) return null
  for (let attempt = 0; attempt < REAL_POSITION_TRIES; attempt += 1) {
    const fen = pick(positions, rng)
    const dests = legalDestinations(fen)
    const movers = [...dests].filter(([, to]) => to.includes(target)).map(([from]) => from)
    if (movers.length === 0) continue
    const from = pick(movers, rng)
    // A promotion has no name without its piece, so it comes back empty and is passed over.
    const san = sansFrom(fen, [{ from, to: target }])[0]
    if (san) return { fen, from, to: target, san, dests }
  }
  return null
}

/**
 * A position in which `color` has a move to `target`: a real one when `positions` has one,
 * otherwise a small one built around the square. Starting from the square lets weak-square
 * rounds choose it, and names like `Nbd7` come up by themselves.
 */
export function createDrillMove(
  target: Square,
  color: Color,
  rng: Rng,
  positions: RealPositions | null = null,
): DrillMove {
  const real = positions && fromRealPosition(target, positions[color], rng)
  if (real) return real
  for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
    const move = tryPosition(target, color, attempt < MAX_TRIES / 2, rng)
    if (move) return move
  }
  throw new RangeError(`No drill move found for ${color} to ${target}`)
}
