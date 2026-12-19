import type { Score } from '@/features/analysis/engine'
import type { Game } from '@/features/games/model'
import type { Classification, ClassificationCounts } from '@/features/games/classification'
import type { GameReview, MoveReview } from '@/features/games/review'
import { themeName } from '@/features/tactics/themeFilter'
import { applyMove } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { parseUci } from '@/lib/chess/uci'
import { phaseOf, type Insights, type Phase } from '@/features/plan/insights'
import type { PlanSession } from '@/features/plan/plan'

/**
 * The verified facts the coach writes from. Everything here comes from Stockfish and the
 * app's own analysis, so commentary built on it cannot invent chess. Scores are given from
 * the owner's side: positive is good for them.
 */

/** Moments the coach walks through per game: enough to tell the story, few enough to read. */
const MAX_MOMENTS = 8
/** Moves of an engine line quoted with each moment. */
const LINE_MOVES = 4

export type Side = 'you' | 'opponent'

/**
 * Which marks make a moment worth stopping at, by side, and how much it matters: the
 * highest are kept when a game has more than {@link MAX_MOMENTS}.
 */
const MOMENT_WEIGHTS: Readonly<Record<Side, Partial<Record<Classification, number>>>> = {
  you: { blunder: 6, miss: 5, brilliant: 5, mistake: 4, great: 3 },
  opponent: { blunder: 4, miss: 3, brilliant: 2, mistake: 2 },
}

/** Marks that mean a move found what the position asked for. */
const FOUND: ReadonlySet<Classification> = new Set(['brilliant', 'great', 'best', 'excellent'])

export interface MomentFact {
  ply: number
  /** "14." for White's move, "14..." for Black's. */
  moveNumber: string
  side: Side
  played: string
  mark: Classification
  /** "+0.30 → −2.10", from the owner's side. */
  swing: string
  /** Stockfish's line from the position before the move, its own choice first. */
  engineLine: string[]
  /** Stockfish's choice, when it differs from the move played. */
  better: string | null
  /** For a great move: the next best move and the score it would have left (owner's side). */
  nextBest: { move: string; score: string } | null
  /** After an opponent's error: the reply that punishes it, and whether the owner played it. */
  punish: { move: string; line: string[]; found: boolean } | null
  phase: Phase
  /** Seconds left on the mover's clock after the move, when recorded. */
  clockSeconds: number | null
}

export interface GameFacts {
  kind: 'game'
  you: { name: string; color: Color; rating: number | null; accuracy: number | null }
  opponent: { name: string; rating: number | null; accuracy: number | null }
  result: 'win' | 'draw' | 'loss' | 'unfinished'
  speed: string
  opening: string | null
  moves: number
  /** How many moves of each mark each side made; marks nobody earned are left out. */
  marks: Record<Side, Partial<Record<Classification, number>>>
  moments: MomentFact[]
  /** Every move of the game in SAN, so the coach may refer to any of them. */
  allMoves: string[]
}

/** A score from `color`'s side, written as players read it: "+1.20", "−0.40", "mate in 3", "mated in 2". */
export function scoreFor(score: Score, color: Color): string {
  if (score.kind === 'mate')
    return score.winner === color ? `mate in ${score.moves}` : `mated in ${score.moves}`
  const pawns = ((color === 'white' ? 1 : -1) * score.value) / 100
  if (Math.abs(pawns) < 0.005) return '0.00'
  return `${pawns > 0 ? '+' : '−'}${Math.abs(pawns).toFixed(2)}`
}

/** The moves of a line in SAN, without numbers, stopping at the first illegal one. */
export function sanLine(fen: string, pv: readonly string[], limit: number): string[] {
  const sans: string[] = []
  let position = fen
  for (const uci of pv.slice(0, limit)) {
    let applied
    try {
      applied = applyMove(position, parseUci(uci))
    } catch {
      break
    }
    if (!applied) break
    sans.push(applied.san)
    position = applied.fen
  }
  return sans
}

/** "12." or "12...", counted from the game's starting position. */
export const moveNumberOf = (game: Pick<Game, 'startFen'>, move: MoveReview): string => {
  const first = Number.parseInt(game.startFen.split(' ')[5] ?? '1', 10) || 1
  const number = Math.ceil(move.ply / 2) + first - 1
  return `${number}${move.color === 'white' ? '.' : '...'}`
}

/** The owner's reply to an opponent's error: what punished it, and whether they found it. */
function punishment(reply: MoveReview | undefined): MomentFact['punish'] {
  if (!reply) return null
  const engineMove = reply.line[0]
  const found = FOUND.has(reply.classification)
  const move = found ? reply.san : reply.best?.san
  if (!move) return null
  // A line is quoted only when it starts with the move named.
  const line = !found || reply.uci === engineMove ? sanLine(reply.fenBefore, reply.line, LINE_MOVES) : []
  return { move, line, found }
}

function momentOf(game: Game, review: GameReview, move: MoveReview, owner: Color): MomentFact {
  const side: Side = move.color === owner ? 'you' : 'opponent'
  const clock = game.clocks[move.ply - 1]
  const opponentError = side === 'opponent' && ['blunder', 'mistake', 'miss'].includes(move.classification)
  return {
    ply: move.ply,
    moveNumber: moveNumberOf(game, move),
    side,
    played: move.san,
    mark: move.classification,
    swing: `${scoreFor(move.before, owner)} → ${scoreFor(move.after, owner)}`,
    engineLine: sanLine(move.fenBefore, move.line, LINE_MOVES),
    better: move.best?.san ?? null,
    nextBest:
      move.classification === 'great' && move.second
        ? { move: move.second.san, score: scoreFor(move.second.score, owner) }
        : null,
    punish: opponentError ? punishment(review.moves[move.ply]) : null,
    phase: phaseOf(move.fenBefore, move.ply - 1),
    clockSeconds: clock == null ? null : Math.round(clock / 1000),
  }
}

/** The moments worth stopping at, the weightiest {@link MAX_MOMENTS}, in game order. */
export function keyMoments(review: GameReview, owner: Color): MoveReview[] {
  const weight = (move: MoveReview) =>
    MOMENT_WEIGHTS[move.color === owner ? 'you' : 'opponent'][move.classification] ?? 0
  return review.moves
    .filter((move) => weight(move) > 0)
    .toSorted((a, b) => weight(b) - weight(a) || a.ply - b.ply)
    .slice(0, MAX_MOMENTS)
    .toSorted((a, b) => a.ply - b.ply)
}

const marksOf = (counts: ClassificationCounts): Partial<Record<Classification, number>> =>
  Object.fromEntries(Object.entries(counts).filter(([, count]) => count > 0))

export function gameFacts(
  game: Game,
  review: GameReview,
  opening: string | null,
  speed: string,
): GameFacts | null {
  const color = game.playerColor
  if (!color) return null
  const opponentColor: Color = color === 'white' ? 'black' : 'white'
  const result =
    game.result === '*'
      ? 'unfinished'
      : game.result === '1/2-1/2'
        ? 'draw'
        : (game.result === '1-0') === (color === 'white')
          ? 'win'
          : 'loss'
  return {
    kind: 'game',
    you: {
      name: game[color].name,
      color,
      rating: game[color].rating,
      accuracy: round(review.accuracy[color]),
    },
    opponent: {
      name: game[opponentColor].name,
      rating: game[opponentColor].rating,
      accuracy: round(review.accuracy[opponentColor]),
    },
    result,
    speed,
    opening,
    moves: Math.ceil(game.moves.length / 2),
    marks: {
      you: marksOf(review.classifications[color]),
      opponent: marksOf(review.classifications[opponentColor]),
    },
    moments: keyMoments(review, color).map((move) => momentOf(game, review, move, color)),
    allMoves: [...game.sans],
  }
}

const round = (value: number | null): number | null => (value === null ? null : Math.round(value))

export interface WeekFacts {
  kind: 'week'
  name: string
  ratingGoal: number | null
  gamesAnalysed: number
  /** Average winning chances given away per move, in percentage points, by phase. */
  lossByPhase: { phase: Phase; averageLoss: number; moves: number; errors: number }[]
  weakestPhase: Phase | null
  missedTactics: { tactic: string; count: number }[]
  timeTrouble: { mistakes: number; inTimeTrouble: number } | null
  conversion: { winningGames: number; won: number } | null
  puzzleRating: number | null
  plan: { title: string; minutes: number; why: string }[]
}

export function weekFacts(input: {
  name: string
  ratingGoal: number | null
  insights: Insights
  puzzleRating: number | null
  plan: readonly PlanSession[]
}): WeekFacts {
  const { insights } = input
  return {
    kind: 'week',
    name: input.name,
    ratingGoal: input.ratingGoal,
    gamesAnalysed: insights.gamesAnalysed,
    lossByPhase: insights.phases.map(({ phase, averageLoss, moves, errors }) => ({
      phase,
      averageLoss: Math.round(averageLoss * 10) / 10,
      moves,
      errors,
    })),
    weakestPhase: insights.weakestPhase,
    missedTactics: insights.missedThemes
      .slice(0, 3)
      .map(({ theme, count }) => ({ tactic: themeName(theme), count })),
    timeTrouble: insights.timeTrouble && {
      mistakes: insights.timeTrouble.errors,
      inTimeTrouble: insights.timeTrouble.inTimeTrouble,
    },
    conversion: insights.conversion,
    puzzleRating: input.puzzleRating === null ? null : Math.round(input.puzzleRating),
    plan: input.plan.map(({ title, minutes, reason }) => ({ title, minutes, why: reason })),
  }
}
