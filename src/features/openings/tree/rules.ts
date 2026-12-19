import { applySan } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { toUci } from '@/lib/chess/uci'
import type { ExplorerPosition, RatingGroup, Speed } from '@/lib/lichess/explorer'

/**
 * The rules that turn Lichess statistics and engine evaluations into a repertoire tree
 * (docs/plans/vienna-course.md). They are applied mechanically, so a tree can be rebuilt and
 * every move traced back to the data that chose it.
 */

export interface TreeRules {
  /** Whose games count: Lichess rating groups and speeds. */
  ratings: readonly RatingGroup[]
  speeds: readonly Speed[]
  /** Early in a line, an opponent reply is prepared when at least this share of games plays it. */
  coverShare: number
  /**
   * Up to this move number the opponent's replies are covered widely; after it only the main
   * replies (`deepCoverShare`) are followed, so the tree stays a size that can be learnt.
   */
  wideUntilMove: number
  /** Deeper in a line, the share of games a reply needs to be prepared. */
  deepCoverShare: number
  /** Rarer replies, down to this share, are prepared early in a line when they are bad enough to punish. */
  rareShare: number
  /** How much a rare reply must lose, in centipawns, to be worth punishing. */
  rareLossCp: number
  /** How much worse than the engine's best a practical choice of ours may be. */
  toleranceCp: number
  /** From this advantage on, any move that keeps it counts as good enough: punish safely. */
  decisiveCp: number
  /** A more practical move must score at least this much better than the engine's best. */
  practicalMargin: number
  /** Positions with fewer games say too little to follow the opponent's replies. */
  minGames: number
  /** A move needs this many games before its score is trusted. */
  minMoveGames: number
  /** The player's moves in a line before the tree stops: "about 10–12 moves". */
  maxMoves: number
  /** The player's moves after a rare blunder: punishing lines stay short. */
  punishMoves: number
}

/**
 * The agreed rules for opening courses (2026-11-13): 3% replies were followed at every depth
 * at first, which grew a tree of thousands of positions, so deeper replies now need 10% and
 * a position needs 500 games to be followed.
 */
export const COURSE_RULES: TreeRules = {
  ratings: [1200, 1400, 1600, 1800],
  speeds: ['rapid', 'classical'],
  coverShare: 0.03,
  wideUntilMove: 4,
  deepCoverShare: 0.1,
  rareShare: 0.005,
  rareLossCp: 150,
  toleranceCp: 30,
  decisiveCp: 200,
  practicalMargin: 0.03,
  minGames: 500,
  minMoveGames: 30,
  maxMoves: 12,
  punishMoves: 2,
}

/** A mate counts as this many centipawns, signed, so it outranks any material score. */
export const MATE_CP = 10_000

export interface MoveStats {
  uci: string
  san: string
  games: number
  /** Share of the position's games that played the move. */
  share: number
  /** Score for the side making the move: wins plus half the draws, per game. */
  score: number
}

export interface PositionStats {
  games: number
  /** Most played first. */
  moves: readonly MoveStats[]
}

/** An engine line's first move, scored in centipawns from the mover's side. */
export interface Candidate {
  uci: string
  san: string
  cp: number
}

export interface Evaluation {
  source: 'lichess-cloud' | 'stockfish'
  depth: number
  /** Best first. */
  candidates: readonly Candidate[]
}

/**
 * Explorer answers as statistics for the side to move. Moves are re-read from their SAN, so
 * castling has chess.js's UCI (e1g1) rather than Lichess's king-takes-rook (e1h1).
 */
export function statsFrom(fen: string, position: ExplorerPosition, mover: Color): PositionStats {
  const scoreOf = (results: { white: number; draws: number; black: number; total: number }) =>
    results.total === 0
      ? 0
      : ((mover === 'white' ? results.white : results.black) + results.draws / 2) / results.total
  const moves = position.moves.flatMap((move) => {
    const applied = applySan(fen, move.san)
    if (!applied) return []
    return [
      {
        uci: toUci(applied.uci),
        san: applied.san,
        games: move.total,
        share: position.total === 0 ? 0 : move.total / position.total,
        score: scoreOf(move),
      },
    ]
  })
  return { games: position.total, moves: moves.toSorted((a, b) => b.games - a.games) }
}

export type ChoiceRule = 'engine' | 'practical' | 'decisive'

export interface OurChoice {
  move: Candidate
  rule: ChoiceRule
  /** The engine's best move, for the record. */
  best: Candidate
}

/**
 * Our move: the engine's best, unless another move that is nearly as good (within the
 * tolerance, or still decisive when the best move wins outright) scores clearly better in
 * the players' games. Returns `null` when the engine found no move.
 */
export function chooseOurMove(
  evaluation: Evaluation,
  stats: PositionStats | null,
  rules: TreeRules,
): OurChoice | null {
  const [best] = evaluation.candidates
  if (!best) return null
  const trusted = (uci: string) =>
    stats?.moves.find((move) => move.uci === uci && move.games >= rules.minMoveGames)
  const bestStats = trusted(best.uci)
  if (!bestStats) return { move: best, rule: 'engine', best }

  const decisive = best.cp >= rules.decisiveCp
  const goodEnough = (candidate: Candidate) =>
    best.cp - candidate.cp <= rules.toleranceCp || (decisive && candidate.cp >= rules.decisiveCp)
  let choice: { move: Candidate; score: number } = { move: best, score: bestStats.score }
  for (const candidate of evaluation.candidates.slice(1)) {
    const candidateStats = trusted(candidate.uci)
    if (!candidateStats || !goodEnough(candidate)) continue
    if (
      candidateStats.score >= bestStats.score + rules.practicalMargin &&
      candidateStats.score > choice.score
    )
      choice = { move: candidate, score: candidateStats.score }
  }
  if (choice.move === best) return { move: best, rule: 'engine', best }
  const rule = best.cp - choice.move.cp <= rules.toleranceCp ? 'practical' : 'decisive'
  return { move: choice.move, rule, best }
}

/** Whether the opponent's replies in `fen` are still covered widely: early in the game. */
export const isWide = (fen: string, rules: TreeRules): boolean =>
  Number(fen.split(' ')[5] ?? '1') <= rules.wideUntilMove

/** The share of games a reply in `fen` needs to be prepared. */
export const coverShareAt = (fen: string, rules: TreeRules): number =>
  isWide(fen, rules) ? rules.coverShare : rules.deepCoverShare

/** Opponent replies in `fen` played often enough to prepare, most played first. */
export const coveredReplies = (fen: string, stats: PositionStats, rules: TreeRules): MoveStats[] =>
  stats.moves.filter((move) => move.share >= coverShareAt(fen, rules))

/**
 * Replies too rare to prepare for their own sake, but common enough to punish if they are
 * bad; only early in a line, where they are met often enough to matter.
 */
export const rareReplies = (fen: string, stats: PositionStats, rules: TreeRules): MoveStats[] =>
  isWide(fen, rules)
    ? stats.moves.filter((move) => move.share < rules.coverShare && move.share >= rules.rareShare)
    : []

/**
 * How much a reply loses, from its mover's side: the best score available minus the score
 * after the reply. `bestCp` is the mover's best; `opponentCpAfter` is the opponent's best
 * score once the reply has been played, from the opponent's side.
 */
export const replyLossCp = (bestCp: number, opponentCpAfter: number): number => bestCp + opponentCpAfter

export const isPunishable = (lossCp: number, rules: TreeRules): boolean => lossCp >= rules.rareLossCp
