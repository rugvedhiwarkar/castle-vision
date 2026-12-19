import {
  boardDestinations,
  movePiece,
  parsePlacement,
  pieceDestinations,
  squaresOf,
  toPlacement,
} from '@/lib/chess/pieceMoves'
import { applyMove, isInCheck, isPromotion, legalDestinations } from '@/lib/chess/position'
import type { Square } from '@/lib/chess/square'
import { toUci, type UciMove } from '@/lib/chess/uci'

/**
 * The practice of the beginners' course (docs/plans/beginner-course.md, "Inside a chapter"): five
 * kinds of exercise, each judged by the rules of chess rather than by a stored answer where the
 * rules can say. Boards of the first two kinds need not be real positions (a lone rook, a knight
 * among pawns); the player is White on them and the other side's pieces never move.
 */

interface ExerciseBase {
  /** Unique in the whole course. */
  id: string
  /** The task, said by the coach above the board. */
  prompt: string
}

/** Bring the piece on `from` to `target` in as few moves as possible; other pieces stand still. */
export interface ReachExercise extends ExerciseBase {
  kind: 'reach'
  /** A FEN placement. */
  board: string
  from: Square
  target: Square
}

/** Take every black piece with the one white piece, in as few moves as possible. */
export interface CaptureExercise extends ExerciseBase {
  kind: 'capture'
  board: string
}

/** Tap squares: those named, or every square the piece on `of` can move to. */
export interface SquaresExercise extends ExerciseBase {
  kind: 'squares'
  board: string
  of?: Square
  squares?: readonly Square[]
}

/** Facts the rules decide, so the tests can check a yes-or-no answer against chess.js. */
export type PositionFact =
  | 'check'
  | 'checkmate'
  | 'stalemate'
  | 'castle-kingside'
  | 'castle-queenside'
  | 'en-passant'
  /** Nobody has enough pieces left to mate. */
  | 'insufficient-material'

/** A question about a real position, answered yes or no, with the reason said after every answer. */
export interface YesNoExercise extends ExerciseBase {
  kind: 'yesno'
  fen: string
  answer: boolean
  reason: string
  /** The rule the answer follows from, when there is one. */
  fact?: PositionFact
}

export type MoveGoal =
  | 'mate'
  | 'promote'
  | 'castle'
  | 'en-passant'
  /** Out of check in one of the three ways. */
  | 'escape-king'
  | 'escape-block'
  | 'escape-capture'
  /** Any of these moves (UCI). */
  | { moves: readonly string[] }

/** Find a move in a real position: the goal says which moves count. */
export interface MoveExercise extends ExerciseBase {
  kind: 'move'
  fen: string
  goal: MoveGoal
  /** Said after the answer, right or not. */
  explanation: string
}

export type BasicsExercise = ReachExercise | CaptureExercise | SquaresExercise | YesNoExercise | MoveExercise

/** Whether an exercise is played on a board of loose pieces rather than a real position. */
export const onPieceBoard = (
  exercise: BasicsExercise,
): exercise is ReachExercise | CaptureExercise | SquaresExercise =>
  exercise.kind === 'reach' || exercise.kind === 'capture' || exercise.kind === 'squares'

/** The square of the one white piece that moves in a reach or capture exercise. */
export function moverOf(exercise: ReachExercise | CaptureExercise): Square {
  if (exercise.kind === 'reach') return exercise.from
  const [mover] = squaresOf(parsePlacement(exercise.board), 'white')
  if (!mover) throw new RangeError(`${exercise.id} has no white piece`)
  return mover
}

/** Whether a reach or capture exercise is done on `board`, with its piece on `mover`. */
export function isComplete(exercise: ReachExercise | CaptureExercise, board: string, mover: Square): boolean {
  return exercise.kind === 'reach'
    ? mover === exercise.target
    : squaresOf(parsePlacement(board), 'black').length === 0
}

/** Where the moving piece may go: only it moves, and only to what its rules allow. */
export function moverDestinations(board: string, mover: Square): Map<Square, Square[]> {
  const pieces = parsePlacement(board)
  const dests = boardDestinations(pieces, 'white')
  const own = dests.get(mover)
  return own ? new Map([[mover, own]]) : new Map()
}

/** The board after the moving piece goes from `from` to `to`. */
export const playOnBoard = (board: string, from: Square, to: Square): string =>
  toPlacement(movePiece(parsePlacement(board), from, to))

/** The most moves a search for the fewest will look at: every exercise is solved in far fewer. */
const MAX_DEPTH = 12

/**
 * The fewest moves that finish a reach or capture exercise (a breadth-first search over the
 * boards it can lead to), or null when it cannot be done.
 */
export function fewestMoves(exercise: ReachExercise | CaptureExercise): number | null {
  let frontier: { board: string; mover: Square }[] = [{ board: exercise.board, mover: moverOf(exercise) }]
  const seen = new Set([`${exercise.board}|${frontier[0]?.mover}`])
  for (let depth = 0; depth <= MAX_DEPTH; depth += 1) {
    if (frontier.some(({ board, mover }) => isComplete(exercise, board, mover))) return depth
    const next: typeof frontier = []
    for (const { board, mover } of frontier) {
      for (const to of moverDestinations(board, mover).get(mover) ?? []) {
        const after = playOnBoard(board, mover, to)
        const key = `${after}|${to}`
        if (seen.has(key)) continue
        seen.add(key)
        next.push({ board: after, mover: to })
      }
    }
    frontier = next
  }
  return null
}

/** The squares a squares exercise wants tapped. */
export function squaresAnswer(exercise: SquaresExercise): Square[] {
  if (exercise.of) return pieceDestinations(parsePlacement(exercise.board), exercise.of)
  return [...(exercise.squares ?? [])]
}

/** Every legal move of the side to move, a promotion once per piece it can become. */
export function legalMoves(fen: string): UciMove[] {
  return [...legalDestinations(fen)].flatMap(([from, targets]) =>
    targets.flatMap((to): UciMove[] =>
      isPromotion(fen, from, to)
        ? (['q', 'r', 'b', 'n'] as const).map((promotion) => ({ from, to, promotion }))
        : [{ from, to }],
    ),
  )
}

const isKingMove = (fen: string, move: UciMove): boolean => parsePlacement(fen).get(move.from)?.type === 'k'

const isCastling = (fen: string, move: UciMove): boolean =>
  isKingMove(fen, move) && Math.abs(move.from.charCodeAt(0) - move.to.charCodeAt(0)) === 2

const isEnPassant = (fen: string, move: UciMove): boolean => {
  const pieces = parsePlacement(fen)
  return pieces.get(move.from)?.type === 'p' && move.from[0] !== move.to[0] && !pieces.has(move.to)
}

/** Whether `move` reaches the exercise's goal. Illegal moves never do. */
export function meetsGoal(exercise: MoveExercise, move: UciMove): boolean {
  const { fen, goal } = exercise
  const applied = applyMove(fen, move)
  if (!applied) return false
  if (typeof goal === 'object') return goal.moves.includes(toUci(move))
  const pieces = parsePlacement(fen)
  switch (goal) {
    case 'mate':
      return applied.isCheckmate
    case 'promote':
      return move.promotion !== undefined
    case 'castle':
      return isCastling(fen, move)
    case 'en-passant':
      return isEnPassant(fen, move)
    case 'escape-king':
      return isInCheck(fen) && isKingMove(fen, move)
    case 'escape-capture':
      return isInCheck(fen) && !isKingMove(fen, move) && pieces.has(move.to)
    case 'escape-block':
      return isInCheck(fen) && !isKingMove(fen, move) && !pieces.has(move.to) && !isEnPassant(fen, move)
  }
}

/** A move that reaches the goal, to show after a miss: a queen when promoting. */
export function goalMove(exercise: MoveExercise): UciMove | null {
  const moves = legalMoves(exercise.fen).filter((move) => meetsGoal(exercise, move))
  return moves.find((move) => move.promotion === 'q') ?? moves[0] ?? null
}
