import { COLORS, FILES, RANKS, SQUARES, type Color, type Square } from '@/lib/chess/square'
import { startOfDay } from '@/lib/time'
import { CURRENT_SCORING, type RoundResult, type TrainerSettings } from './model'
import { assessSquares, weakestSquares, type SquareBook, type SquareRecords } from './squareStats'
import { accuracy } from './stats'

/** How coordinate training is going, for the coach, the plan and the stats page. */

const MIN_JUDGED_ON_LINE = 4
const WEAK_LINE_FROM = 0.35
const WEAK_LINE_MARGIN = 0.15
const MISSES_MATTER_BELOW = 0.8
const ALL_CLEAR_JUDGED = 32
const MIN_ROUND_ANSWERS = 5
const RECENT_ROUNDS = 20
const TREND_ROUNDS = 30
const WARMUP_SECONDS = 60
const WARMUP_SQUARES_NAMED = 3

const SIDE_NAMES: Readonly<Record<Color, string>> = { white: 'White', black: 'Black' }

interface Line {
  name: string
  squares: readonly Square[]
}

const LINES: readonly Line[] = [
  ...FILES.map((file) => ({
    name: `The ${file}-file`,
    squares: SQUARES.filter((square) => square.charAt(0) === file),
  })),
  ...RANKS.map((rank) => ({
    name: `Rank ${rank}`,
    squares: SQUARES.filter((square) => square.charAt(1) === rank),
  })),
]

const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length

/**
 * The coach's word after a round, drawn only from measured answers: the file or rank that
 * stands out as weaker than the rest, or nothing if the evidence isn't there yet.
 */
export function coachRemark(records: SquareRecords, side: Color): string | null {
  const assessment = assessSquares(records)
  const judged = [...assessment.values()].filter(({ weakness }) => weakness !== null)
  const overall = mean(judged.map(({ weakness }) => weakness ?? 0))

  const worst = LINES.map(({ name, squares }) => {
    const entries = squares.flatMap((square) => {
      const entry = assessment.get(square)
      return entry?.weakness != null ? [entry] : []
    })
    return { name, entries, weakness: mean(entries.map(({ weakness }) => weakness ?? 0)) }
  })
    .filter(({ entries }) => entries.length >= MIN_JUDGED_ON_LINE)
    .toSorted((a, b) => b.weakness - a.weakness)[0]

  if (worst && worst.weakness >= WEAK_LINE_FROM && worst.weakness >= overall + WEAK_LINE_MARGIN) {
    const attempts = worst.entries.reduce((sum, entry) => sum + entry.attempts, 0)
    const correct = worst.entries.reduce((sum, entry) => sum + entry.correct, 0)
    const trouble = correct / attempts < MISSES_MATTER_BELOW ? 'costing you points' : 'slowing you down'
    return `${worst.name} is ${trouble} as ${SIDE_NAMES[side]}. A Weak squares round will bring it up.`
  }
  if (judged.length >= ALL_CLEAR_JUDGED && judged.every(({ level }) => level !== 'weak')) {
    return `No file or rank is holding you back as ${SIDE_NAMES[side]}. Try the other side next.`
  }
  return null
}

export interface CoordinateStats {
  rounds: number
  /** Share right over the latest rounds, 0–100. */
  recentAccuracy: number | null
  /** Points gained or lost against the rounds before those. */
  change: number | null
  /** Squares known well in the find drill, out of 64. */
  solid: Readonly<Record<Color, number>>
  /** Accuracy round by round, oldest first. */
  trend: { at: number; accuracy: number }[]
}

function pooledAccuracy(rounds: readonly RoundResult[]): number | null {
  return accuracy({
    correct: rounds.reduce((sum, round) => sum + round.correct, 0),
    mistakes: rounds.reduce((sum, round) => sum + round.mistakes, 0),
  })
}

/** Summary for the stats page; `history` is newest first, as stored. */
export function coordinateStats(history: readonly RoundResult[], book: SquareBook): CoordinateStats {
  const scored = history.filter(
    (round) =>
      round.scoring === CURRENT_SCORING &&
      round.step === null &&
      round.correct + round.mistakes >= MIN_ROUND_ANSWERS,
  )
  const recent = scored.slice(0, RECENT_ROUNDS)
  const earlier = scored.slice(RECENT_ROUNDS, RECENT_ROUNDS * 2)
  const recentAccuracy = pooledAccuracy(recent)
  const earlierAccuracy = pooledAccuracy(earlier)
  const solidCount = (side: Color) =>
    [...assessSquares(book.find[side]).values()].filter(({ level }) => level === 'solid').length

  return {
    rounds: history.length,
    recentAccuracy,
    change: recentAccuracy === null || earlierAccuracy === null ? null : recentAccuracy - earlierAccuracy,
    solid: { white: solidCount('white'), black: solidCount('black') },
    trend: scored
      .slice(0, TREND_ROUNDS)
      .toReversed()
      .map((round) => ({ at: round.finishedAt, accuracy: accuracy(round) ?? 0 })),
  }
}

export interface Warmup {
  detail: string
  reason: string
  doneToday: boolean
  /** The weak squares it is aimed at. */
  squares: readonly Square[]
  settings: Partial<TrainerSettings>
}

const listOf = (items: readonly string[]): string =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`

/** A minute of finding squares for the day's plan, aimed at the weaker side if one is known. */
export function coordinateWarmup(history: readonly RoundResult[], book: SquareBook, now: number): Warmup {
  const today = startOfDay(now)
  const doneToday = history.some((round) => startOfDay(round.finishedAt) === today)
  const [side, weak] = COLORS.map(
    (color) => [color, weakestSquares(assessSquares(book.find[color]), SQUARES.length)] as const,
  )
    .toSorted((a, b) => b[1].length - a[1].length)
    .at(0) as readonly [Color, ReturnType<typeof weakestSquares>]
  const base = { mode: 'find', length: WARMUP_SECONDS, survival: false, showCoordinates: false } as const

  if (weak.length === 0) {
    return {
      detail: doneToday ? 'Done today' : 'One minute of finding squares',
      reason: '',
      doneToday,
      squares: [],
      settings: { ...base, focus: 'all' },
    }
  }
  const named = weak.slice(0, WARMUP_SQUARES_NAMED).map(({ square }) => square)
  return {
    detail: doneToday ? 'Done today' : `One minute on your weak squares as ${SIDE_NAMES[side]}`,
    reason: `${listOf(named)} ${named.length === 1 ? 'needs' : 'need'} work.`,
    doneToday,
    squares: named,
    settings: { ...base, focus: 'weak', side },
  }
}
