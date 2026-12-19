import { applyMove } from '@/lib/chess/position'
import { parseUci } from '@/lib/chess/uci'
import { seededRng } from '@/lib/random'
import type { PlayoutGoal } from '../catalogue'
import type { TablebaseAnswer, TablebaseMove } from '../tablebase/tablebase'
import { chooseDefence, goodMoves, judgeMove, type MistakeReason } from './judge'
import type { MistakeFacts } from './words'

/** Analyses a position; the tablebase in the app, a fake in tests. */
export type Analyse = (fen: string) => Promise<TablebaseAnswer>

/** Plies a self-played line may last before par is given up on. */
const PAR_LIMIT_PLIES = 200

/**
 * Par: how many moves the player needs with perfect play, found by playing the position out
 * with the fastest winning move against the longest defence, until the play-out's own rules
 * say the goal is reached (mate or promotion). `null` for a hold goal, for winning a pawn, and
 * when the line does not reach the goal (it always should).
 */
export async function selfPlayPar(fen: string, goal: PlayoutGoal, analyse: Analyse): Promise<number | null> {
  // The tables count moves to the next capture or pawn move, and the defender's own pawn moves
  // count too, so a line chosen by them shuffles instead of winning the pawn (a rook line met
  // the fifty-move rule). How fast a pawn can be won is not known, so there is no par.
  if (goal.kind === 'hold' || goal.kind === 'capture') return null
  // The defence is drawn the same way each time, so par does not change between visits.
  const rng = seededRng(1)
  let position = fen
  let answer = await analyse(position)
  let moves = 0
  for (let ply = 0; ply < PAR_LIMIT_PLIES; ply++) {
    const playerToMove = ply % 2 === 0
    const move = playerToMove ? goodMoves(goal, answer)[0] : chooseDefence(answer, rng)
    if (!move) return null
    const next = applyMove(position, parseUci(move.uci))
    if (!next) return null
    // Each position depends on the previous move, so the analyses run one after another.
    // oxlint-disable-next-line no-await-in-loop
    const after = await analyse(next.fen)
    if (playerToMove) {
      moves++
      const verdict = judgeMove(goal, { uci: move.uci, fenAfter: next.fen, after, playerMoves: moves })
      if (verdict.kind === 'goal') return moves
      if (verdict.kind === 'spoils') return null
    }
    position = next.fen
    answer = after
  }
  return null
}

/** The piece (FEN letter) on `square` in `fen`'s placement, if any. */
export function pieceOn(fen: string, square: string): string | null {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square.charAt(1))
  const row = (fen.split(' ')[0] ?? '').split('/')[8 - rank] ?? ''
  let column = 0
  for (const char of row) {
    if (/\d/.test(char)) column += Number(char)
    else if (column++ === file) return char
    if (column > file) return null
  }
  return null
}

export interface Mistake {
  facts: MistakeFacts
  /** The move that would have kept the result, for an arrow. */
  better: TablebaseMove | null
}

/** What went wrong, from the answers before and after the player's move. */
export function describeMistake(
  goal: PlayoutGoal,
  reason: MistakeReason,
  before: TablebaseAnswer,
  fenAfter: string,
  after: TablebaseAnswer,
): Mistake {
  const reply = after.moves.length > 0 ? chooseDefence(after, seededRng(1)) : null
  const better = goodMoves(goal, before)[0] ?? null
  const captures = reply?.uci ? pieceOn(fenAfter, reply.uci.slice(2, 4)) : null
  return {
    facts: {
      reason,
      goal,
      reply: reply ? { san: reply.san, captures } : null,
      better: better?.san ?? null,
    },
    better,
  }
}
