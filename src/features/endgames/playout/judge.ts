import { pick, type Rng } from '@/lib/random'
import type { PlayoutGoal } from '../catalogue'
import type { TablebaseAnswer, TablebaseMove } from '../tablebase/tablebase'

/**
 * The rules of a play-out (docs/plans/endgame-course.md, "Play-out mode"): which moves keep
 * the result, how the computer defends, and how a finished play-out is graded. Everything here
 * reads tablebase answers and decides; the hook around it does the waiting.
 */

/** Half-moves without a capture or pawn move after which the game is drawn. */
export const FIFTY_MOVE_PLIES = 100

export type MistakeReason =
  /** The opponent has no move and is not in check. */
  | 'stalemate'
  /** Still a win on the board, but not before the fifty-move rule draws it. */
  | 'fifty-moves'
  /** A win thrown away: with best play it is a draw. */
  | 'draw'
  /** A draw (or win) thrown away: with best play the opponent now wins. */
  | 'loss'

export type Verdict = { kind: 'keeps' } | { kind: 'goal' } | { kind: 'spoils'; reason: MistakeReason }

export interface PlayedMove {
  uci: string
  /** The position after the move, opponent to move. */
  fenAfter: string
  /** The tablebase's answer for that position. */
  after: TablebaseAnswer
  /** The player's moves so far, this one included. */
  playerMoves: number
}

const clockOf = (fen: string): number => Number(fen.split(' ')[4]) || 0
const isPromotion = (uci: string): boolean => uci.length === 5
/** Whether the side to move in `fen` still has a pawn. */
const sideToMoveHasPawn = (fen: string): boolean => {
  const [placement = '', turn = 'w'] = fen.split(' ')
  return placement.includes(turn === 'w' ? 'P' : 'p')
}

/** Whether a win for the side to move (`answer.wdl === 2`) arrives before the fifty-move rule. */
const winsInTime = (answer: TablebaseAnswer, fen: string): boolean =>
  answer.wdl === 2 && clockOf(fen) + Math.abs(answer.dtz) <= FIFTY_MOVE_PLIES

/** Judges the player's move from the position it leads to. */
export function judgeMove(goal: PlayoutGoal, { uci, fenAfter, after, playerMoves }: PlayedMove): Verdict {
  if (goal.kind === 'hold') {
    // The opponent moves next: it is the side that must not be able to win.
    if (winsInTime(after, fenAfter)) return { kind: 'spoils', reason: 'loss' }
    // Held long enough, stalemate, or the attacker (to move now) has lost the pawn.
    if (playerMoves >= goal.moves || after.stalemate || !sideToMoveHasPawn(fenAfter)) return { kind: 'goal' }
    return { kind: 'keeps' }
  }
  if (after.checkmate) return { kind: 'goal' }
  if (after.stalemate) return { kind: 'spoils', reason: 'stalemate' }
  if (after.wdl === -1) return { kind: 'spoils', reason: 'fifty-moves' }
  if (after.wdl !== -2) return { kind: 'spoils', reason: after.wdl > 0 ? 'loss' : 'draw' }
  if (clockOf(fenAfter) + Math.abs(after.dtz) > FIFTY_MOVE_PLIES)
    return { kind: 'spoils', reason: 'fifty-moves' }
  if (goal.kind === 'promote' && isPromotion(uci)) return { kind: 'goal' }
  // The opponent (to move now) has lost its last pawn.
  if (goal.kind === 'capture' && !sideToMoveHasPawn(fenAfter)) return { kind: 'goal' }
  return { kind: 'keeps' }
}

const known = (moves: readonly TablebaseMove[]) => moves.filter((move) => move.wdl !== null)
const bestResult = (moves: readonly TablebaseMove[]) => Math.max(...moves.map((move) => move.wdl ?? -2))

/** Mate distance where known, else distance to zeroing; smaller is faster for the winner. */
const winDistance = (move: TablebaseMove) => move.dtm ?? move.dtz ?? Infinity
/** For a losing mover, how long the loss is put off (larger is better). */
const lossDistance = (move: TablebaseMove) => Math.abs(move.dtm ?? move.dtz ?? 0)

/**
 * The moves that achieve the goal from the player's position, fastest first. For a hold
 * goal, every move that keeps the draw.
 */
export function goodMoves(goal: PlayoutGoal, answer: TablebaseAnswer): TablebaseMove[] {
  const moves = known(answer.moves)
  if (goal.kind === 'hold') return moves.filter((move) => (move.wdl ?? -2) >= 0)
  return moves.filter((move) => move.wdl === 2).toSorted((a, b) => winDistance(a) - winDistance(b))
}

/**
 * The computer's move: the best result it can get, and when it is losing, the defence that
 * lasts longest (to mate where known, else to the next capture or pawn move). Ties are broken
 * at random, so the same position is not always defended the same way.
 */
export function chooseDefence(answer: TablebaseAnswer, rng: Rng): TablebaseMove {
  const moves = known(answer.moves)
  if (moves.length === 0) throw new RangeError('No move to defend with')
  const best = bestResult(moves)
  const candidates = moves.filter((move) => move.wdl === best)
  // Stockfish lists its moves best first and knows no distances: follow its own choice.
  const first = candidates[0]
  if (answer.source === 'engine' && first) return first
  if (best > 0) {
    const fastest = Math.min(...candidates.map(winDistance))
    return pick(
      candidates.filter((move) => winDistance(move) === fastest),
      rng,
    )
  }
  if (best < 0) {
    const longest = Math.max(...candidates.map(lossDistance))
    return pick(
      candidates.filter((move) => lossDistance(move) === longest),
      rng,
    )
  }
  return pick(candidates, rng)
}

export type Grade = 'missed' | 'solved' | 'clean'

/** Extra moves over par still graded Clean: half of par, at least five. */
export const cleanSlack = (par: number): number => Math.max(5, Math.ceil(par / 2))

/**
 * Missed after any mistake; Solved otherwise; Clean when a win took at most par (the moves
 * perfect play needs) plus the slack. Holding a draw has no par, so it is Solved at best.
 */
export function grade(goal: PlayoutGoal, mistakes: number, playerMoves: number, par: number | null): Grade {
  if (mistakes > 0) return 'missed'
  if (goal.kind === 'hold' || par === null) return 'solved'
  return playerMoves <= par + cleanSlack(par) ? 'clean' : 'solved'
}
