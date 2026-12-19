import type { Score } from '@/features/analysis/engine'
import { scoreFor, sanLine } from '@/features/coach/facts'
import { classifyMove, type Classification } from '@/features/games/classification'
import type { PositionEval } from '@/features/games/model'
import { judge, whiteWinPercent, type Judgement } from '@/features/games/review'
import { phaseOf, type Phase } from '@/features/plan/insights'
import { applyMove } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { parseUci } from '@/lib/chess/uci'

/**
 * What the coach knows about one move of a live game, all of it from Stockfish: the
 * move's mark, how the evaluation moved and what was better. His remarks, whether written
 * by rule or reworded by Claude, may only use these facts.
 */

/** Moves of Stockfish's line quoted with a remark. */
const LINE_MOVES = 4

export type Speaker = 'you' | 'coach'

export interface LiveMoveFact {
  /** 1 for the first move of the game. */
  ply: number
  /** "14." for White's move, "14..." for Black's. */
  moveNumber: string
  side: Speaker
  played: string
  mark: Classification
  /** "+0.30 → −2.10", from the player's side. */
  swing: string
  /** Stockfish's choice, when it differs from the move played. */
  better: string | null
  /** Stockfish's line from the position before the move, its own choice first. */
  line: string[]
  phase: Phase
}

export interface LiveMoveInput {
  ply: number
  uci: string
  fenBefore: string
  /** Stockfish on the position before the move (with its second choice, for great moves). */
  before: PositionEval
  /** Stockfish's score once the move is played. */
  after: Score
  playerColor: Color
  /** The move before this one, already judged, so a missed punishment can be told apart. */
  previous: { uci: string; san: string; judgement: Judgement | null; moverWinBefore: number } | null
}

const moverWin = (score: Score, mover: Color): number => {
  const white = whiteWinPercent(score)
  return mover === 'white' ? white : 100 - white
}

export const moverOf = (ply: number): Color => (ply % 2 === 1 ? 'white' : 'black')

const moveNumberOf = (ply: number): string => `${Math.ceil(ply / 2)}${ply % 2 === 1 ? '.' : '...'}`

/** The judged move, for the next move's {@link LiveMoveInput.previous}, and its fact. */
export interface JudgedMove {
  fact: LiveMoveFact
  previous: NonNullable<LiveMoveInput['previous']>
}

/** Marks one move of a live game and gathers the facts the coach may talk about. */
export function judgeLiveMove(input: LiveMoveInput): JudgedMove | null {
  const { ply, uci, fenBefore, before, after, playerColor, previous } = input
  const applied = applyMove(fenBefore, parseUci(uci))
  if (!applied) return null
  const mover = moverOf(ply)
  const winBefore = moverWin(before.score, mover)
  const winAfter = moverWin(after, mover)
  const judgement = judge(before.score, after, mover)
  const engineMove = before.pv[0]
  const mark = classifyMove({
    color: mover,
    uci,
    san: applied.san,
    fenBefore,
    fenAfter: applied.fen,
    winBefore,
    winAfter,
    engine: { move: engineMove, score: before.score, second: before.second },
    judgement,
    inBook: false,
    previous,
  })
  const line = sanLine(fenBefore, before.pv, LINE_MOVES)
  return {
    fact: {
      ply,
      moveNumber: moveNumberOf(ply),
      side: mover === playerColor ? 'you' : 'coach',
      played: applied.san,
      mark,
      swing: `${scoreFor(before.score, playerColor)} → ${scoreFor(after, playerColor)}`,
      better: engineMove && engineMove !== uci ? (line[0] ?? null) : null,
      line,
      phase: phaseOf(fenBefore, ply - 1),
    },
    previous: { uci, san: applied.san, judgement, moverWinBefore: winBefore },
  }
}

/**
 * The facts sent for rewording. On the coach's own moves Stockfish's choice and line are
 * left out, so Claude cannot give away how to punish his slip.
 */
export const factsForRemark = (fact: LiveMoveFact): LiveMoveFact =>
  fact.side === 'coach' ? { ...fact, better: null, line: [] } : fact

/**
 * Every move a remark about `fact` may mention. On the coach's own moves that is only the
 * move itself: naming Stockfish's line there would give away how to punish it.
 */
export const mentionableMoves = (fact: LiveMoveFact): string[] =>
  fact.side === 'coach' ? [fact.played] : [fact.played, ...(fact.better ? [fact.better] : []), ...fact.line]
