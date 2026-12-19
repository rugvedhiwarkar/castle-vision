import { winningChances } from '@/features/analysis/evaluation'
import type { Score } from '@/features/analysis/engine'
import { legalMoveCount, readBoard, type BoardReader, type PieceType } from '@/lib/chess/position'
import type { Color, Square } from '@/lib/chess/square'
import type { Judgement } from './review'

/**
 * A name for every move, from brilliant to blunder, so a review reads like a coach's
 * marks rather than a column of numbers. The bad end reuses Lichess's judgements (the
 * same thresholds as accuracy and puzzles); the good end grades how close a move came
 * to Stockfish's choice and singles out sacrifices and only moves.
 */

export const CLASSIFICATIONS = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'forced',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
] as const
export type Classification = (typeof CLASSIFICATIONS)[number]

export const CLASSIFICATION_LABELS: Readonly<Record<Classification, string>> = {
  brilliant: 'Brilliant',
  great: 'Great move',
  best: 'Best move',
  excellent: 'Excellent',
  good: 'Good',
  book: 'Book move',
  forced: 'Forced',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  miss: 'Missed chance',
  blunder: 'Blunder',
}

/** Winning-percentage loss (0–100, mover's side) still counted as excellent. */
const EXCELLENT_LOSS = 2
/**
 * How much better than the second-best move (in winning chances, −1…1) a move must be to
 * be great. Lower than the puzzle margin: a puzzle needs a single answer beyond doubt,
 * praise only needs the alternatives to have been clearly worse.
 */
export const GREAT_MARGIN = 0.3
/** A brilliant move leaves the mover at least level and not already winning anyway. */
const BRILLIANT_MIN_WIN = 50
const BRILLIANT_MAX_WIN_BEFORE = 97
/** A great move must leave the mover with a fighting chance; saving a lost game is not great. */
const GREAT_MIN_WIN = 25
/** Material given up, net of anything captured, that makes a move a sacrifice. */
const SACRIFICE_MIN = 2
/** How far below the pre-error position a reply may leave the mover and still be a miss. */
const MISS_TOLERANCE = 5

const VALUES: Readonly<Record<PieceType, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const other = (color: Color): Color => (color === 'white' ? 'black' : 'white')

/**
 * The squares of `color`'s pieces (pawns and the king aside) that the opponent could win:
 * attacked by something cheaper, or attacked and not defended. Pins and deeper exchanges
 * are left to the engine; this only has to spot pieces put en prise.
 */
export function hangingPieces(position: string | BoardReader, color: Color): Map<Square, number> {
  const board = typeof position === 'string' ? readBoard(position) : position
  const hanging = new Map<Square, number>()
  for (const piece of board.pieces) {
    if (piece.color !== color || piece.type === 'p' || piece.type === 'k') continue
    const value = VALUES[piece.type]
    const attackers = board.attackers(piece.square, other(color))
    if (attackers.length === 0) continue
    const defended = board.attackers(piece.square, color).length > 0
    const cheapest = Math.min(
      ...attackers.map((square) => {
        const attacker = board.pieceAt(square)
        // A king can only take an undefended piece.
        return attacker?.type === 'k'
          ? defended
            ? Number.POSITIVE_INFINITY
            : 0
          : VALUES[attacker?.type ?? 'p']
      }),
    )
    if (cheapest < value || (!defended && Number.isFinite(cheapest))) hanging.set(piece.square, value)
  }
  return hanging
}

/**
 * Whether a move leaves material for the taking that was not already hanging, worth at
 * least {@link SACRIFICE_MIN} more than anything it captured.
 */
export function isSacrifice(fenBefore: string, fenAfter: string, uci: string, color: Color): boolean {
  const from = uci.slice(0, 2) as Square
  const to = uci.slice(2, 4) as Square
  const boardBefore = readBoard(fenBefore)
  const captured = boardBefore.pieceAt(to)
  const capturedValue = captured && captured.color !== color ? VALUES[captured.type] : 0
  const before = hangingPieces(boardBefore, color)
  let given = 0
  for (const [square, value] of hangingPieces(fenAfter, color)) {
    const wasHanging = square === to ? before.has(from) : before.has(square)
    if (!wasHanging) given = Math.max(given, value)
  }
  return given - capturedValue >= SACRIFICE_MIN
}

const chancesFor = (score: Score, color: Color): number =>
  (color === 'white' ? 1 : -1) * winningChances(score)

export interface ClassifyInput {
  color: Color
  uci: string
  san: string
  fenBefore: string
  fenAfter: string
  /** The mover's winning percentage (0–100) before and after the move. */
  winBefore: number
  winAfter: number
  /** Stockfish's choice before the move, with its score, and its second choice if known. */
  engine: {
    move: string | undefined
    score: Score
    second: { move: string; score: Score } | null | undefined
  }
  /** The Lichess judgement of the move's loss. */
  judgement: Judgement | null
  /** Every move so far, this one included, is opening theory. */
  inBook: boolean
  /** The opponent's move just before, with the mover's winning percentage before it. */
  previous: { uci: string; san: string; judgement: Judgement | null; moverWinBefore: number } | null
}

const isRecapture = (input: ClassifyInput): boolean =>
  input.previous !== null &&
  input.san.includes('x') &&
  input.previous.san.includes('x') &&
  input.previous.uci.slice(2, 4) === input.uci.slice(2, 4)

/** Whether the move was the only good one: the next best was clearly worse. */
function isOnlyGoodMove(input: ClassifyInput): boolean {
  const { second, score } = input.engine
  if (!second) return false
  return chancesFor(score, input.color) - chancesFor(second.score, input.color) >= GREAT_MARGIN
}

export function classifyMove(input: ClassifyInput): Classification {
  if (input.inBook) return 'book'
  // A second engine line proves there was another legal move, which saves counting them all.
  if (!input.engine.second && legalMoveCount(input.fenBefore) === 1) return 'forced'
  const { judgement, previous } = input
  if (judgement) {
    const punishable = previous?.judgement === 'mistake' || previous?.judgement === 'blunder'
    const gaveItBack = judgement === 'mistake' || judgement === 'blunder'
    if (punishable && gaveItBack && input.winAfter >= (previous?.moverWinBefore ?? 0) - MISS_TOLERANCE) {
      return 'miss'
    }
    return judgement
  }
  const loss = input.winBefore - input.winAfter
  const engineMove = input.engine.move === input.uci
  if (!engineMove && loss > EXCELLENT_LOSS) return 'good'
  if (
    input.winBefore <= BRILLIANT_MAX_WIN_BEFORE &&
    input.winAfter >= BRILLIANT_MIN_WIN &&
    isSacrifice(input.fenBefore, input.fenAfter, input.uci, input.color)
  ) {
    return 'brilliant'
  }
  if (!engineMove) return loss <= 0 ? 'best' : 'excellent'
  if (input.winAfter >= GREAT_MIN_WIN && !isRecapture(input) && isOnlyGoodMove(input)) return 'great'
  return 'best'
}

export type ClassificationCounts = Record<Classification, number>

export const emptyClassificationCounts = (): ClassificationCounts =>
  Object.fromEntries(CLASSIFICATIONS.map((classification) => [classification, 0])) as ClassificationCounts
