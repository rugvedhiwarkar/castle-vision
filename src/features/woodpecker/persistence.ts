import { z } from 'zod'
import { mergeLists } from '@/lib/storage/merges'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import { SET_SOURCES, type WoodpeckerSet } from './model'

const attemptSchema = z.object({
  solved: z.boolean(),
  ms: z.number().int().nonnegative(),
  at: z.number().int().nonnegative().nullable(),
})

const cycleSchema = z.object({
  startedAt: z.number().int().nonnegative(),
  completedAt: z.number().int().nonnegative().nullable(),
  attempts: z.array(attemptSchema),
})

const weekday = z.literal([0, 1, 2, 3, 4, 5, 6])

const scheduleSchema = z.object({
  perDay: z.number().int().positive().max(500),
  days: z.array(weekday).max(7),
})

const setSchema = z
  .object({
    id: z.string().min(1),
    name: z.string(),
    // Sets made before mistake sets existed all drew from the pool.
    source: z.enum(SET_SOURCES).default('pool'),
    createdAt: z.number().int().nonnegative(),
    ratingRange: z.tuple([z.number().int(), z.number().int()]),
    themes: z.array(z.string()),
    schedule: scheduleSchema.nullable(),
    targetCycles: z.number().int().positive(),
    puzzleIds: z.array(z.string().min(1)).min(1),
    cycles: z.array(cycleSchema).min(1),
  })
  .refine((set) => set.cycles.every((cycle) => cycle.attempts.length <= set.puzzleIds.length), {
    message: 'A cycle has more attempts than the set has puzzles',
  }) satisfies z.ZodType<WoodpeckerSet>

/**
 * v1 sets predate themes, schedules and attempt timestamps: they drew from every theme,
 * had no schedule, and their past attempts have no date.
 */
function migrate(data: unknown, fromVersion: number): unknown {
  if (fromVersion !== 1 || !Array.isArray(data)) return undefined
  return data.map((set: Record<string, unknown>) => ({
    ...set,
    themes: [],
    schedule: null,
    cycles: Array.isArray(set['cycles'])
      ? set['cycles'].map((cycle: Record<string, unknown>) => ({
          ...cycle,
          attempts: Array.isArray(cycle['attempts'])
            ? cycle['attempts'].map((attempt: Record<string, unknown>) => ({ ...attempt, at: null }))
            : cycle['attempts'],
        }))
      : set['cycles'],
  }))
}

const attemptsIn = (set: WoodpeckerSet) =>
  set.cycles.reduce((total, cycle) => total + cycle.attempts.length, 0)

export const setsStore = createPersistentStore({
  key: 'tactics.woodpecker.sets',
  cloud: true,
  version: 2,
  schema: z.array(setSchema),
  fallback: [],
  migrate,
  // Sets made on two devices are all kept, newest first; a set worked on both keeps the further progress.
  merge: (versions) =>
    mergeLists(
      versions,
      (set) => set.id,
      (local, remote) => (attemptsIn(remote) > attemptsIn(local) ? remote : local),
    ).toSorted((a, b) => b.createdAt - a.createdAt),
})
