import { COLORS, SQUARES, type Color, type Square } from '@/lib/chess/square'
import type { Rng } from '@/lib/random'
import { DRILL_MODES, type Attempt, type DrillMode } from './model'

/** Only recent answers count, so a square stops being weak once the player has learnt it. */
export const ATTEMPT_WINDOW = 8
/** One slip says little: a square gets a verdict from its second answer on. */
const MIN_ATTEMPTS = 2
/** Speed is judged against the player's own pace, which takes a few known squares to establish. */
const MIN_SQUARES_FOR_PACE = 8
/** Differences this small are mouse travel, not knowledge. */
const PACE_GRACE_MS = 150
const WEAK_FROM = 0.5
const SHAKY_FROM = 0.2
/** Squares without a verdict are asked about as often as half-weak ones, so they get measured. */
const UNKNOWN_WEAKNESS = 0.5
const WEAKNESS_WEIGHT = 8

export type SquareAttempt = Pick<Attempt, 'ms' | 'correct'>
export type SquareRecords = Partial<Record<Square, SquareAttempt[]>>
/** Kept per drill and side: knowing e4 as White says little about finding it as Black. */
export type SquareBook = Record<DrillMode, Record<Color, SquareRecords>>

export type SquareLevel = 'weak' | 'shaky' | 'solid' | 'unknown'

export interface SquareAssessment {
  square: Square
  level: SquareLevel
  attempts: number
  correct: number
  /** Median time of the correct answers. */
  typicalMs: number | null
  /** 0 (solid) to 1 (weakest); `null` until the square has enough answers. */
  weakness: number | null
}

export const EMPTY_BOOK: SquareBook = Object.fromEntries(
  DRILL_MODES.map((mode) => [mode, Object.fromEntries(COLORS.map((color) => [color, {}]))]),
) as SquareBook

/** Adds answers to the records, keeping each square's most recent ones. */
export function recordAttempts(records: SquareRecords, attempts: readonly Attempt[]): SquareRecords {
  const next: SquareRecords = { ...records }
  for (const { square, ms, correct } of attempts) {
    next[square] = [...(next[square] ?? []), { ms, correct }].slice(-ATTEMPT_WINDOW)
  }
  return next
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = values.toSorted((a, b) => a - b)
  const upper = sorted[Math.floor(sorted.length / 2)] as number
  if (sorted.length % 2 === 1) return upper
  return Math.round(((sorted[sorted.length / 2 - 1] as number) + upper) / 2)
}

const levelOf = (weakness: number | null): SquareLevel => {
  if (weakness === null) return 'unknown'
  if (weakness >= WEAK_FROM) return 'weak'
  return weakness >= SHAKY_FROM ? 'shaky' : 'solid'
}

/**
 * Judges every square against the player's own pace, so the same rules suit a beginner
 * taking four seconds a square and a master taking under one. Each miss in eight, or each
 * quarter slower than usual, adds a quarter to a square's weakness.
 */
export function assessSquares(records: SquareRecords): ReadonlyMap<Square, SquareAssessment> {
  const measured = SQUARES.map((square) => {
    const answers = records[square] ?? []
    const correctTimes = answers.filter((answer) => answer.correct).map((answer) => answer.ms)
    return {
      square,
      attempts: answers.length,
      correct: correctTimes.length,
      typicalMs: median(correctTimes),
    }
  })
  const known = measured.flatMap(({ attempts, typicalMs }) =>
    attempts >= MIN_ATTEMPTS && typicalMs !== null ? [typicalMs] : [],
  )
  const pace = known.length >= MIN_SQUARES_FOR_PACE ? median(known) : null

  return new Map(
    measured.map((entry) => {
      let weakness: number | null = null
      if (entry.attempts >= MIN_ATTEMPTS) {
        const missRate = 1 - entry.correct / entry.attempts
        const slowness =
          pace !== null && entry.typicalMs !== null
            ? Math.max(0, (entry.typicalMs - pace - PACE_GRACE_MS) / pace)
            : 0
        weakness = Math.min(1, missRate * 2 + slowness)
      }
      return [entry.square, { ...entry, weakness, level: levelOf(weakness) }]
    }),
  )
}

/** The squares most in need of practice, weakest first. */
export function weakestSquares(
  assessment: ReadonlyMap<Square, SquareAssessment>,
  limit: number,
): SquareAssessment[] {
  return [...assessment.values()]
    .filter(({ level }) => level === 'weak' || level === 'shaky')
    .toSorted((a, b) => (b.weakness ?? 0) - (a.weakness ?? 0))
    .slice(0, limit)
}

/** A random square, favouring weak and unmeasured ones; solid squares still come up now and then. */
export function pickWeakSquare(records: SquareRecords, exclude: readonly Square[], rng: Rng): Square {
  const excluded = new Set(exclude)
  const weighted = [...assessSquares(records).values()]
    .filter(({ square }) => !excluded.has(square))
    .map(({ square, weakness }) => ({
      square,
      weight: 1 + (weakness ?? UNKNOWN_WEAKNESS) * WEAKNESS_WEIGHT,
    }))
  const total = weighted.reduce((sum, { weight }) => sum + weight, 0)
  let remaining = rng() * total
  for (const { square, weight } of weighted) {
    remaining -= weight
    if (remaining < 0) return square
  }
  const last = weighted.at(-1)
  if (!last) throw new RangeError('pickWeakSquare() excluded every square')
  return last.square
}
