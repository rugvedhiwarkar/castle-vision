import { ideaThemes } from '../themeFilter'

/**
 * Puzzle dashboard figures, after lichess.org/training/dashboard: totals, rating trend,
 * and how well each theme goes, measured by a performance rating.
 */

export interface RatedRound {
  puzzleId: string
  at: number
  solved: boolean
  puzzleRating: number
  /** The player's rating after this round. */
  rating: number
}

export const PERIODS = [
  { id: '7d', label: '7 days', days: 7 },
  { id: '30d', label: '30 days', days: 30 },
  { id: '90d', label: '90 days', days: 90 },
  { id: 'all', label: 'All time', days: null },
] as const

export type PeriodId = (typeof PERIODS)[number]['id']

const DAY_MS = 86_400_000

/** Rounds within the period ending at `now`, oldest first. */
export function roundsInPeriod<T extends { at: number }>(
  newestFirst: readonly T[],
  period: PeriodId,
  now: number,
): T[] {
  const days = PERIODS.find((option) => option.id === period)?.days ?? null
  const since = days === null ? Number.NEGATIVE_INFINITY : now - days * DAY_MS
  return newestFirst.filter((round) => round.at >= since).toReversed()
}

/** How far a performance may sit from the average puzzle rating, as in FIDE's table. */
const PERFORMANCE_SPREAD = 800

/**
 * Performance rating by the linear approximation: the average puzzle rating, plus 400
 * per net win per puzzle. Rough on few rounds, which is why themes need a minimum.
 */
export function performance(rounds: readonly Pick<RatedRound, 'solved' | 'puzzleRating'>[]): number | null {
  if (rounds.length === 0) return null
  const average = rounds.reduce((sum, round) => sum + round.puzzleRating, 0) / rounds.length
  const wins = rounds.filter((round) => round.solved).length
  const swing = (400 * (2 * wins - rounds.length)) / rounds.length
  return Math.round(average + Math.max(-PERFORMANCE_SPREAD, Math.min(PERFORMANCE_SPREAD, swing)))
}

export interface PeriodSummary {
  played: number
  solved: number
  /** 0–1, or null with nothing played. */
  solveRate: number | null
  performance: number | null
  /** Rating change across the period: last rating minus the rating before the first round. */
  ratingChange: number | null
}

export function summarizePeriod(rounds: readonly RatedRound[], ratingBefore: number | null): PeriodSummary {
  const solved = rounds.filter((round) => round.solved).length
  const last = rounds.at(-1)
  return {
    played: rounds.length,
    solved,
    solveRate: rounds.length === 0 ? null : solved / rounds.length,
    performance: performance(rounds),
    ratingChange: last && ratingBefore !== null ? last.rating - ratingBefore : null,
  }
}

export interface ThemeStats {
  theme: string
  played: number
  solved: number
  solveRate: number
  performance: number
}

/** Themes need this many rounds before their performance means anything. */
export const MIN_THEME_ROUNDS = 5

/** Per-theme results for the rounds whose puzzles are known, most played first. */
export function themeStats(
  rounds: readonly RatedRound[],
  themesOf: (puzzleId: string) => readonly string[] | undefined,
): ThemeStats[] {
  const byTheme = new Map<string, RatedRound[]>()
  for (const round of rounds) {
    for (const theme of ideaThemes(themesOf(round.puzzleId) ?? [])) {
      const list = byTheme.get(theme) ?? []
      list.push(round)
      byTheme.set(theme, list)
    }
  }
  return [...byTheme]
    .map(([theme, list]) => {
      const solved = list.filter((round) => round.solved).length
      return {
        theme,
        played: list.length,
        solved,
        solveRate: solved / list.length,
        performance: performance(list) ?? 0,
      }
    })
    .toSorted((a, b) => b.played - a.played || a.theme.localeCompare(b.theme))
}

/**
 * Strongest and weakest themes among those with enough rounds, judged against the
 * player's overall performance so the split stays meaningful as the rating moves.
 */
export function strengthsAndWeaknesses(
  stats: readonly ThemeStats[],
  overall: number | null,
  count = 5,
): { strengths: ThemeStats[]; weaknesses: ThemeStats[] } {
  if (overall === null) return { strengths: [], weaknesses: [] }
  const eligible = stats.filter((stat) => stat.played >= MIN_THEME_ROUNDS)
  const byPerformance = eligible.toSorted((a, b) => b.performance - a.performance)
  return {
    strengths: byPerformance.filter((stat) => stat.performance > overall).slice(0, count),
    weaknesses: byPerformance
      .filter((stat) => stat.performance < overall)
      .toReversed()
      .slice(0, count),
  }
}
