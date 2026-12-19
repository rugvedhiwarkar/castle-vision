import type { Square } from '@/lib/chess/square'
import { parseUci } from '@/lib/chess/uci'
import { CENTRE, hangingPieces, minorsAtHome, readPlacement } from './board'
import {
  follows,
  principleById,
  TOLERANCE_BY_COURSE,
  toleranceOf,
  type Principle,
  type PrincipleId,
} from './catalogue'
import { classifyMove } from './rules'

/**
 * Judging an exercise (docs/plans/opening-principles-course.md, "Judging exercises"): many
 * opening moves are fine, so an exercise names the rules it is about and Stockfish has the last
 * word. Every legal move was scored offline when the pool was built, so judging is instant.
 *
 * - Right: follows one of the exercise's rules and loses at most the tolerance of the course that
 *   teaches its first rule (half a pawn in Foundation, a third in Advanced).
 * - Playable: within the tolerance, but not the rule's move.
 * - Miss: loses more, whether or not it follows a rule. Any hint makes the result a miss too.
 */

/** About half a pawn: Foundation's tolerance, and that of the play-outs and the middlegame. */
export const TOLERANCE_CP = TOLERANCE_BY_COURSE.foundation

/** Scores of mates: a mate in `n` moves for the mover is `MATE_SCORE - n`, being mated is negative. */
export const MATE_SCORE = 10_000

/** A mate in `moves` for the side to move (negative `moves`: being mated) as a score. */
export const mateScore = (moves: number): number =>
  moves > 0 ? MATE_SCORE - moves : moves < 0 ? -MATE_SCORE - moves : -MATE_SCORE

export interface ScoredPosition {
  fen: string
  principles: readonly PrincipleId[]
  /** Every legal move (UCI) with its score in centipawns from the mover's side. */
  scores: Readonly<Record<string, number>>
}

export type ExerciseVerdict =
  /** `principle`: the rule the move follows. */
  | { kind: 'right'; principle: PrincipleId; loss: number }
  | { kind: 'playable'; loss: number }
  /** `principle`: set when the move followed a rule and still lost too much. */
  | { kind: 'miss'; loss: number; principle: PrincipleId | null }

export type ExerciseOutcome = ExerciseVerdict['kind']

const bestScore = (scores: Readonly<Record<string, number>>): number => Math.max(...Object.values(scores))

/** What `uci` loses against the best move; an unscored move loses everything. */
export const lossOf = (scores: Readonly<Record<string, number>>, uci: string): number => {
  const score = scores[uci]
  return score === undefined ? Infinity : bestScore(scores) - score
}

/** The first of `principles` that the move follows, if any. */
function followedRule(fen: string, uci: string, principles: readonly PrincipleId[]): PrincipleId | null {
  const facts = classifyMove(fen, parseUci(uci))
  if (!facts) return null
  return principles.find((id) => follows(principleById(id), facts.tags)) ?? null
}

/** How strictly `exercise` is judged: by the course that teaches its first rule. */
export const exerciseTolerance = (exercise: Pick<ScoredPosition, 'principles'>): number => {
  const [first] = exercise.principles
  return first ? toleranceOf(principleById(first)) : TOLERANCE_CP
}

/** Judges `uci` in `exercise`. An unscored move (it cannot happen for a legal one) is a miss. */
export function judgeExercise(exercise: ScoredPosition, uci: string): ExerciseVerdict {
  const score = exercise.scores[uci]
  const principle = followedRule(exercise.fen, uci, exercise.principles)
  if (score === undefined) return { kind: 'miss', loss: Infinity, principle }
  const loss = bestScore(exercise.scores) - score
  if (loss > exerciseTolerance(exercise)) return { kind: 'miss', loss, principle }
  return principle ? { kind: 'right', principle, loss } : { kind: 'playable', loss }
}

/** What the exercise counts as: any help turns it into a miss, as in puzzles. */
export const exerciseOutcome = (verdict: Pick<ExerciseVerdict, 'kind'>, helped: boolean): ExerciseOutcome =>
  helped ? 'miss' : verdict.kind

/** The moves judged right, best first: the first is the one Viktor shows. */
export function rightMoves(exercise: ScoredPosition): string[] {
  return Object.entries(exercise.scores)
    .toSorted(([, a], [, b]) => b - a)
    .map(([uci]) => uci)
    .filter((uci) => judgeExercise(exercise, uci).kind === 'right')
}

/** Whether an exercise is fair: at least one right move, so the rule really is the answer. */
export const hasRightMove = (exercise: ScoredPosition): boolean => rightMoves(exercise).length > 0

/**
 * The squares the Hint button lights up: for a Foundation rule, the pieces and squares the rule
 * is about, never the answer itself; for an Advanced rule, which is about the whole position,
 * the piece that should move.
 */
export function exerciseHintSquares(exercise: ScoredPosition): Square[] {
  const principle = principleById(exercise.principles[0] ?? 'centre-pawn')
  if (principle.course === 'foundation') return hintSquares(exercise.fen, principle)
  const [best] = rightMoves(exercise)
  return best ? [parseUci(best).from] : []
}

/** The squares a Foundation rule's hint lights up in `fen`. */
export function hintSquares(fen: string, principle: Principle): Square[] {
  const board = readPlacement(fen)
  const color = (fen.split(' ')[1] ?? 'w') === 'w' ? 'white' : 'black'
  const own = (kind: string) => board.pieces.filter((piece) => piece.color === color && piece.kind === kind)
  const centrePawns = own('p').filter((piece) => piece.square[0] === 'd' || piece.square[0] === 'e')
  switch (principle.id) {
    case 'centre-pawn':
      return [...CENTRE, ...centrePawns.map((piece) => piece.square)]
    case 'aim-centre':
      return [...CENTRE, ...minorsAtHome(board, color).map((piece) => piece.square)]
    case 'develop':
    case 'one-move-per-piece':
    case 'queen-home':
    case 'few-pawns':
    case 'f-pawn':
      return minorsAtHome(board, color).map((piece) => piece.square)
    case 'castle':
      return [...own('k'), ...own('r')].map((piece) => piece.square)
    case 'guard-f7': {
      const target = color === 'white' ? 'f2' : 'f7'
      return [target, ...board.attackers(target, color === 'white' ? 'black' : 'white').map((p) => p.square)]
    }
    case 'loose':
    case 'why-free':
      return hangingPieces(board, color).map((piece) => piece.square)
    case 'punish':
    case 'safe-material':
      return hangingPieces(board, color === 'white' ? 'black' : 'white').map((piece) => piece.square)
    case 'connect-rooks':
      return own('r').map((piece) => piece.square)
    default:
      return []
  }
}
