import { CURRENT_SCORING, isRanked, type RoundConfig, type RoundResult } from './model'

export const HISTORY_LIMIT = 500

/** Prepends a result (newest first), dropping the oldest beyond `limit`. */
export function appendResult(
  history: readonly RoundResult[],
  result: RoundResult,
  limit = HISTORY_LIMIT,
): RoundResult[] {
  return [result, ...history].slice(0, limit)
}

/** Board labels and weak-square targeting change the difficulty, so they get their own bests. */
const sameConfig = (a: RoundConfig, b: RoundConfig): boolean =>
  a.mode === b.mode &&
  a.orientation === b.orientation &&
  a.length === b.length &&
  a.survival === b.survival &&
  a.focus === b.focus &&
  a.showCoordinates === b.showCoordinates

/** Highest score for comparable rounds, or `null` when none exist or the config isn't ranked. */
export function personalBest(history: readonly RoundResult[], config: RoundConfig): number | null {
  if (!isRanked(config)) return null
  return history.reduce<number | null>(
    (best, result) =>
      result.scoring === CURRENT_SCORING && sameConfig(result, config)
        ? Math.max(best ?? 0, result.correct)
        : best,
    null,
  )
}

export function isNewPersonalBest(result: RoundResult, previousBest: number | null): boolean {
  return isRanked(result) && result.correct > 0 && result.correct > (previousBest ?? 0)
}

/** Share of correct answers as an integer percentage, or `null` with no attempts. */
export function accuracy({ correct, mistakes }: Pick<RoundResult, 'correct' | 'mistakes'>): number | null {
  const attempts = correct + mistakes
  return attempts === 0 ? null : Math.round((correct / attempts) * 100)
}

/** Mean seconds per correct answer, or `null` when nothing was answered correctly. */
export function secondsPerSquare({ startedAt, finishedAt, correct }: RoundResult): number | null {
  return correct === 0 ? null : (finishedAt - startedAt) / 1000 / correct
}
