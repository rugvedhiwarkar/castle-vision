import { COLORS, type Color } from '@/lib/chess/square'

/**
 * A game rating from Maia: the rating at which Maia, a network trained to play like humans
 * of each rating, finds the player's actual moves most likely. One game is a small sample,
 * so this says how a player played that day, not what their rating is.
 */

/** Maia's range. */
export const MIN_RATING = 600
export const MAX_RATING = 2600

/** First pass: the whole range, coarsely. */
export const COARSE_GRID: readonly number[] = [600, 1000, 1400, 1800, 2200, 2600]

/** Second pass: steps of 100 around the coarse best fit. */
const FINE_OFFSETS: readonly number[] = [-200, -100, 100, 200]

/** Fewer moves than this say too little to name a rating. */
export const MIN_FIT_MOVES = 6

/** Moves used per player at most: Maia is slow, and more moves barely move the estimate. */
export const MAX_FIT_MOVES = 25

/** Floor on a move's probability, so one move Maia never expected cannot rule a rating out. */
const PROBABILITY_FLOOR = 1e-4

/** For each move, Maia's probability of the move played, by the rating asked. */
type MoveOddsByRating = ReadonlyMap<number, number>

/**
 * The rating whose Maia best explains the moves, among the ratings every move was asked at.
 * Null when there are too few moves.
 */
export function bestFitRating(moves: readonly MoveOddsByRating[]): number | null {
  if (moves.length < MIN_FIT_MOVES) return null
  const ratings = [...(moves[0]?.keys() ?? [])].filter((rating) => moves.every((move) => move.has(rating)))
  let best: { rating: number; logLikelihood: number } | null = null
  for (const rating of ratings.toSorted((a, b) => a - b)) {
    const logLikelihood = moves.reduce(
      (sum, move) => sum + Math.log(Math.max(PROBABILITY_FLOOR, move.get(rating) ?? 0)),
      0,
    )
    if (!best || logLikelihood > best.logLikelihood) best = { rating, logLikelihood }
  }
  return best?.rating ?? null
}

/** Up to `limit` items spread evenly over `items`, keeping their order. */
export function spread<T>(items: readonly T[], limit: number): T[] {
  if (items.length <= limit) return [...items]
  return Array.from({ length: limit }, (_, index) => items[Math.floor((index * items.length) / limit)] as T)
}

export interface FitMove {
  color: Color
  /** Position before the move, and the move played there. */
  fen: string
  uci: string
  /** The rating of the player facing the mover, which Maia also takes into account. */
  opponentRating: number | null
}

/** Maia's probabilities for every legal move in `fen`, once per pair of ratings, in order. */
export type MoveOdds = (
  fen: string,
  ratings: readonly { self: number; opponent: number }[],
) => Promise<readonly (readonly { uci: string; probability: number }[])[]>

/** The ratings of the second pass around `best`, within Maia's range. */
export const fineRatings = (best: number): number[] =>
  FINE_OFFSETS.map((offset) => best + offset).filter((rating) => rating >= MIN_RATING && rating <= MAX_RATING)

/**
 * Each side's best-fit rating over `moves` (book and forced moves left out by the caller):
 * a coarse pass over the whole range, then a fine one around each side's best. Positions
 * are asked one at a time, at all of a pass's ratings at once; `signal` stops between them.
 */
export async function estimateRatings(
  moves: readonly FitMove[],
  odds: MoveOdds,
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<Record<Color, number | null>> {
  const bySide = Object.fromEntries(
    COLORS.map((color) => [
      color,
      spread(
        moves.filter((move) => move.color === color),
        MAX_FIT_MOVES,
      ).map((move) => ({ move, odds: new Map<number, number>() })),
    ]),
  ) as Record<Color, { move: FitMove; odds: Map<number, number> }[]>
  const fitted = COLORS.filter((color) => bySide[color].length >= MIN_FIT_MOVES)
  const total = fitted.reduce((sum, color) => sum + bySide[color].length * 2, 0)
  let done = 0

  const ask = async (entry: { move: FitMove; odds: Map<number, number> }, ratings: readonly number[]) => {
    signal?.throwIfAborted()
    const { move } = entry
    const answers = await odds(
      move.fen,
      ratings.map((rating) => ({ self: rating, opponent: move.opponentRating ?? rating })),
    )
    for (const [index, rating] of ratings.entries()) {
      entry.odds.set(
        rating,
        answers[index]?.find((candidate) => candidate.uci === move.uci)?.probability ?? 0,
      )
    }
    done += 1
    onProgress?.(done, total)
  }

  const result: Record<Color, number | null> = { white: null, black: null }
  for (const color of fitted) {
    const entries = bySide[color]
    // One engine, one position at a time.
    // oxlint-disable-next-line no-await-in-loop
    for (const entry of entries) await ask(entry, COARSE_GRID)
    const coarse = bestFitRating(entries.map((entry) => entry.odds))
    const fine = coarse === null ? [] : fineRatings(coarse)
    // oxlint-disable-next-line no-await-in-loop
    for (const entry of entries) await ask(entry, fine)
    result[color] = bestFitRating(entries.map((entry) => entry.odds))
  }
  return result
}
