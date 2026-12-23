import { z } from 'zod'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import { pick, shuffle, type Rng } from '@/lib/random'
import { countUsage } from '@/features/usage/usage'

/**
 * Test chapters (docs/plans/endgame-course.md, "Chapters"): drill positions mixed from the
 * endings a part of the course covers, scored. Misses lapse each ending's concept card, so
 * the review brings back what the test showed is shaky.
 */

/**
 * `positions` endings (or other topics) for a test: each of `endings` as evenly as the count
 * allows, in random order, never the same one twice in a row when another is left to put between them.
 */
export function testQueue<T>(endings: readonly T[], positions: number, rng: Rng): T[] {
  if (endings.length === 0) return []
  // Which endings get the positions that do not divide evenly is left to chance.
  const order = shuffle(endings, rng)
  const remaining = new Map(
    order.map((ending, index) => [
      ending,
      Math.floor(positions / order.length) + (index < positions % order.length ? 1 : 0),
    ]),
  )
  const queue: T[] = []
  for (let k = 0; k < positions; k++) {
    const left = [...remaining].filter(([, count]) => count > 0)
    const others = left.filter(([ending]) => ending !== queue.at(-1))
    const candidates = others.length > 0 ? others : left
    // Drawing from the endings with most left keeps a repeat from being forced at the end.
    const most = Math.max(...candidates.map(([, count]) => count))
    const [chosen] = pick(
      candidates.filter(([, count]) => count === most),
      rng,
    )
    queue.push(chosen)
    remaining.set(chosen, (remaining.get(chosen) ?? 1) - 1)
  }
  return queue
}

export interface TestResult {
  /** Positions right in the best attempt. */
  best: number
  /** Positions right last time. */
  last: number
  total: number
  attempts: number
}

const resultSchema = z.object({
  best: z.number().int().nonnegative(),
  last: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  attempts: z.number().int().positive(),
}) satisfies z.ZodType<TestResult>

/** Results by `<course id>/<chapter id>`. */
export const testResultsStore = createPersistentStore({
  key: 'endgames.tests',
  cloud: true,
  version: 1,
  schema: z.record(z.string().min(1), resultSchema),
  fallback: {},
})

export const testKey = (courseId: string, chapterId: string): string => `${courseId}/${chapterId}`

/** Saves a finished test's score, and counts it among the anonymous usage counts by course. */
export function saveTestResult(key: string, right: number, total: number): void {
  testResultsStore.set((results) => recordTest(results, key, right, total))
  countUsage('test-finished', key.slice(0, key.indexOf('/')))
}

export function recordTest(
  results: Readonly<Record<string, TestResult>>,
  key: string,
  right: number,
  total: number,
): Record<string, TestResult> {
  const previous = results[key]
  return {
    ...results,
    [key]: {
      best: Math.max(previous?.best ?? 0, right),
      last: right,
      total,
      attempts: (previous?.attempts ?? 0) + 1,
    },
  }
}
