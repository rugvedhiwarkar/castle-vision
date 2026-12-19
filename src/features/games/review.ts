import { winningChances } from '@/features/analysis/evaluation'
import type { Score } from '@/features/analysis/engine'
import { replayPositions, sansFrom, sideToMove } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { parseUci, type UciMove } from '@/lib/chess/uci'
import {
  classifyMove,
  emptyClassificationCounts,
  type Classification,
  type ClassificationCounts,
} from './classification'
import type { Game, PositionEval } from './model'

/**
 * What Stockfish's evaluations say about a game, computed the way Lichess does so the
 * numbers feel familiar: moves are judged by how much of the mover's winning chances they
 * throw away, and accuracy follows Lichess's published formula.
 * https://lichess.org/page/accuracy
 */

export const JUDGEMENTS = ['inaccuracy', 'mistake', 'blunder'] as const
export type Judgement = (typeof JUDGEMENTS)[number]

/** The annotation symbols Lichess and chess books use for each judgement. */
export const JUDGEMENT_GLYPHS: Readonly<Record<Judgement, string>> = {
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
}

/** Loss of winning chances (on Lichess's −1…1 scale) that earns each judgement. */
const THRESHOLDS: readonly (readonly [number, Judgement])[] = [
  [0.3, 'blunder'],
  [0.2, 'mistake'],
  [0.1, 'inaccuracy'],
]

export interface MoveReview {
  /** 1 for the first move of the game. */
  ply: number
  color: Color
  san: string
  uci: string
  /** The position before the move. */
  fenBefore: string
  /** Scores before and after the move, from White's point of view. */
  before: Score
  after: Score
  /** The engine's choice in the position before the move, if it differs from the move played. */
  best: { uci: string; san: string; pv: readonly string[] } | null
  /** Stockfish's line from the position before the move, whether or not it was played. */
  line: readonly string[]
  /** Stockfish's second choice before the move, when the analysis kept it. */
  second: { uci: string; san: string; score: Score } | null
  judgement: Judgement | null
  /** Lichess's accuracy for this one move, 0–100. */
  accuracy: number
  /** The coach's mark for the move, from brilliant to blunder. */
  classification: Classification
}

export type JudgementCounts = Record<Judgement, number>

export interface GameReview {
  moves: readonly MoveReview[]
  /** White's winning chances as a percentage, one per position: the evaluation graph. */
  whiteWinPercents: readonly number[]
  accuracy: Record<Color, number | null>
  counts: Record<Color, JudgementCounts>
  classifications: Record<Color, ClassificationCounts>
}

export interface ReviewOptions {
  /** Whether a position is named opening theory; without it no move is marked as book. */
  isBook?: (fen: string) => boolean
}

/** White's chance of winning as a percentage, 0–100. */
export const whiteWinPercent = (score: Score): number => 50 + 50 * winningChances(score)

export function judge(before: Score, after: Score, mover: Color): Judgement | null {
  const sign = mover === 'white' ? 1 : -1
  const loss = sign * (winningChances(before) - winningChances(after))
  return THRESHOLDS.find(([threshold]) => loss >= threshold)?.[1] ?? null
}

/** Lichess's accuracy of one move from the mover's winning percentages before and after it. */
export function moveAccuracy(winBefore: number, winAfter: number): number {
  if (winAfter >= winBefore) return 100
  const raw =
    103.166_810_071_164_9 * Math.exp(-0.043_544_153_867_539_51 * (winBefore - winAfter)) -
    3.166_924_740_191_411
  // Lichess adds one point for the engine's own imprecision.
  return Math.min(100, Math.max(0, raw + 1))
}

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length

function standardDeviation(values: readonly number[]): number {
  const average = mean(values)
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)))
}

/** A side's accuracy from its moves: the mean of a weighted and a harmonic mean. */
function combineAccuracies(entries: readonly { accuracy: number; weight: number }[]): number | null {
  if (entries.length === 0) return null
  const totalWeight = entries.reduce((sum, entry) => sum + entry.weight, 0)
  const weightedMean = entries.reduce((sum, entry) => sum + entry.accuracy * entry.weight, 0) / totalWeight
  const harmonicMean =
    entries.length / entries.reduce((sum, entry) => sum + 1 / Math.max(1, entry.accuracy), 0)
  return (weightedMean + harmonicMean) / 2
}

/**
 * One side's game accuracy: the average of a volatility-weighted mean (moves in sharp
 * phases count more) and a harmonic mean (one blunder weighs heavily), as on Lichess.
 */
export function gameAccuracies(
  whiteWinPercents: readonly number[],
  firstMover: Color,
): Record<Color, number | null> {
  const moveCount = whiteWinPercents.length - 1
  if (moveCount < 1) return { white: null, black: null }
  const windowSize = Math.min(8, Math.max(2, Math.floor(whiteWinPercents.length / 10)))
  const firstWindow = whiteWinPercents.slice(0, windowSize)
  const windows = [
    ...Array.from({ length: windowSize - 2 }, () => firstWindow),
    ...Array.from({ length: Math.max(1, whiteWinPercents.length - windowSize + 1) }, (_, i) =>
      whiteWinPercents.slice(i, i + windowSize),
    ),
  ]
  const weighted: Record<Color, { accuracy: number; weight: number }[]> = { white: [], black: [] }
  for (let i = 0; i < moveCount; i += 1) {
    const before = whiteWinPercents[i] ?? 50
    const after = whiteWinPercents[i + 1] ?? 50
    const color: Color = (i % 2 === 0) === (firstMover === 'white') ? 'white' : 'black'
    const accuracy = color === 'white' ? moveAccuracy(before, after) : moveAccuracy(100 - before, 100 - after)
    const weight = Math.min(12, Math.max(0.5, standardDeviation(windows[i] ?? firstWindow)))
    weighted[color].push({ accuracy, weight })
  }
  return { white: combineAccuracies(weighted.white), black: combineAccuracies(weighted.black) }
}

const emptyCounts = (): JudgementCounts => ({ inaccuracy: 0, mistake: 0, blunder: 0 })

/** The game's positions as FEN, starting position first. */
export const positionsOf = (game: Pick<Game, 'startFen' | 'moves'>): string[] =>
  replayPositions(game.startFen, game.moves.map(parseUci))

const parsed = (uci: string | undefined): UciMove | null => {
  if (!uci) return null
  try {
    return parseUci(uci)
  } catch {
    return null
  }
}

/** The names of the engine's first and second choices in `fen`, read from one board. */
function engineSans(fen: string, best: string | undefined, second: string | undefined): (string | null)[] {
  const moves = [parsed(best), parsed(second)]
  const legal = moves.filter((move) => move !== null)
  if (legal.length === 0) return [null, null]
  const sans = sansFrom(fen, legal)
  let next = 0
  return moves.map((move) => (move === null ? null : (sans[next++] ?? null)))
}

/** The review of a fully analysed game; null while any position is still unanalysed. */
export function reviewGame(game: Game, { isBook }: ReviewOptions = {}): GameReview | null {
  const evals = game.analysis?.positions
  const fens = positionsOf(game)
  if (!evals || evals.length !== fens.length || fens.length !== game.moves.length + 1) return null
  if (evals.some((entry) => entry === null)) return null
  const scores = (evals as PositionEval[]).map((entry) => entry.score)
  const whiteWinPercents = scores.map(whiteWinPercent)
  const counts = { white: emptyCounts(), black: emptyCounts() }
  const classifications = { white: emptyClassificationCounts(), black: emptyClassificationCounts() }
  const moverWin = (index: number, color: Color) => {
    const white = whiteWinPercents[index] ?? 50
    return color === 'white' ? white : 100 - white
  }
  let inBook = isBook !== undefined
  const moves: MoveReview[] = []

  for (const [index, uci] of game.moves.entries()) {
    const fenBefore = fens[index] ?? game.startFen
    const color = sideToMove(fenBefore)
    const before = scores[index] as Score
    const after = scores[index + 1] as Score
    const fenAfter = fens[index + 1] ?? fenBefore
    const { pv, second } = evals[index] as PositionEval
    const bestUci = pv[0]
    const [bestName, secondSan] = engineSans(fenBefore, bestUci, second?.move)
    const bestSan = bestUci && bestUci !== uci ? (bestName ?? null) : null
    const judgement = bestSan === null ? null : judge(before, after, color)
    if (judgement) counts[color][judgement] += 1
    const winBefore = moverWin(index, color)
    const winAfter = moverWin(index + 1, color)
    const san = game.sans[index] ?? uci
    inBook &&= isBook?.(fenAfter) === true
    const previous = moves.at(-1)
    const classification = classifyMove({
      color,
      uci,
      san,
      fenBefore,
      fenAfter,
      winBefore,
      winAfter,
      engine: { move: bestUci, score: before, second },
      judgement,
      inBook,
      previous: previous
        ? {
            uci: previous.uci,
            san: previous.san,
            judgement: previous.judgement,
            moverWinBefore: moverWin(index - 1, color),
          }
        : null,
    })
    classifications[color][classification] += 1
    moves.push({
      ply: index + 1,
      color,
      san,
      uci,
      fenBefore,
      before,
      after,
      best: bestUci && bestSan ? { uci: bestUci, san: bestSan, pv } : null,
      line: pv,
      second: second && secondSan ? { uci: second.move, san: secondSan, score: second.score } : null,
      judgement,
      accuracy: moveAccuracy(winBefore, winAfter),
      classification,
    })
  }

  return {
    moves,
    whiteWinPercents,
    accuracy: gameAccuracies(whiteWinPercents, sideToMove(game.startFen)),
    counts,
    classifications,
  }
}

/** How much of the game is analysed, 0–1. */
export function analysisProgress(game: Pick<Game, 'analysis' | 'moves'>): number {
  const positions = game.analysis?.positions
  if (!positions) return 0
  return positions.filter((entry) => entry !== null).length / (game.moves.length + 1)
}

const reviews = new WeakMap<Game, GameReview | null>()

/** {@link reviewGame}, remembered per stored game object (records are replaced, never mutated). */
export function reviewOf(game: Game): GameReview | null {
  if (!reviews.has(game)) reviews.set(game, reviewGame(game))
  return reviews.get(game) ?? null
}

/** A move as the summary sees it: who played it, the scores around it and its grade. */
export interface SummaryMove {
  ply: number
  color: Color
  before: Score
  after: Score
  judgement: Judgement | null
}

/**
 * What lists and statistics need from an analysed game, read from Stockfish's saved scores
 * alone: no position is replayed and no move is classified, so it is quick for hundreds
 * of games. The numbers are the same as the full review's.
 */
export interface GameSummary {
  moves: readonly SummaryMove[]
  whiteWinPercents: readonly number[]
  accuracy: Record<Color, number | null>
  counts: Record<Color, JudgementCounts>
}

/** The summary of a fully analysed game; null while any position is still unanalysed. */
export function summarizeGame(game: Pick<Game, 'startFen' | 'moves' | 'analysis'>): GameSummary | null {
  const evals = game.analysis?.positions
  if (!evals || evals.length !== game.moves.length + 1 || evals.some((entry) => entry === null)) return null
  const positions = evals as PositionEval[]
  const firstMover = sideToMove(game.startFen)
  const whiteWinPercents = positions.map((entry) => whiteWinPercent(entry.score))
  const counts = { white: emptyCounts(), black: emptyCounts() }
  const moves = game.moves.map((uci, index): SummaryMove => {
    const color: Color = (index % 2 === 0) === (firstMover === 'white') ? 'white' : 'black'
    const before = (positions[index] as PositionEval).score
    const after = (positions[index + 1] as PositionEval).score
    const best = positions[index]?.pv[0]
    // As in the full review: playing the engine's own move is never an error.
    const judgement = best && best !== uci ? judge(before, after, color) : null
    if (judgement) counts[color][judgement] += 1
    return { ply: index + 1, color, before, after, judgement }
  })
  return { moves, whiteWinPercents, accuracy: gameAccuracies(whiteWinPercents, firstMover), counts }
}

const summaries = new WeakMap<Game, GameSummary | null>()

/** {@link summarizeGame}, remembered per stored game object. */
export function summaryOf(game: Game): GameSummary | null {
  if (!summaries.has(game)) summaries.set(game, summarizeGame(game))
  return summaries.get(game) ?? null
}
