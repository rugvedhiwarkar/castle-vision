import { Chess } from 'chess.js'
import { stockfish, type Score } from '@/features/analysis/engine'
import { preferencesStore } from '@/preferences/persistence'
import type { Color } from '@/lib/chess/square'
import { mateScore, MATE_SCORE } from './judge'

/**
 * Live engine judgement for the opening play-outs (exercises are scored offline): the score of
 * a position for the side to move, in the same centipawns and mate scores as the exercise pool.
 */

/** Deep enough to see a hanging piece or a short trap, quick enough between moves. */
export const PLAYOUT_DEPTH = 12

export interface PositionEval {
  /** Centipawns for the side to move; mates as in {@link mateScore}. */
  score: number
  /** The engine's best move (UCI), or null when the game is over. */
  best: string | null
}

/** A White-point-of-view engine score as a score for `side`. */
export function scoreFor(score: Score, side: Color): number {
  if (score.kind === 'mate') {
    if (score.moves === 0) return score.winner === side ? MATE_SCORE : -MATE_SCORE
    return mateScore(score.winner === side ? score.moves : -score.moves)
  }
  return side === 'white' ? score.value : -score.value
}

/** Stockfish's view of `fen`, with the game's end judged without a search. */
export async function evaluate(fen: string, signal?: AbortSignal): Promise<PositionEval> {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) return { score: -MATE_SCORE, best: null }
  if (chess.isDraw() || chess.isStalemate()) return { score: 0, best: null }
  const engine = stockfish[preferencesStore.get().engineStrength]
  const analysis = await engine.analyse(fen, { limits: { depth: PLAYOUT_DEPTH }, signal })
  const line = analysis.lines[0]
  const side: Color = chess.turn() === 'w' ? 'white' : 'black'
  return { score: line ? scoreFor(line.score, side) : 0, best: analysis.bestMove ?? line?.pv[0] ?? null }
}
