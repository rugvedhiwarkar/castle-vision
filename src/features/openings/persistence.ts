import { z } from 'zod'
import { later, mergeRecords, type Versions } from '@/lib/storage/merges'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import type { Memory } from './srs'

/** A card's FSRS memory as stored; shared with the endgame concept cards. */
export const memorySchema = z.object({
  phase: z.enum(['learning', 'review', 'relearning']),
  dueAt: z.number().int().nonnegative(),
  lastReviewAt: z.number().int().nonnegative(),
  introducedAt: z.number().int().nonnegative(),
  stability: z.number().nonnegative(),
  stabilityFast: z.number().nonnegative(),
  difficulty: z.number().nonnegative(),
  scheduledDays: z.number().nonnegative(),
  learningStep: z.number().int().nonnegative(),
  reps: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
}) satisfies z.ZodType<Memory>

/** Cards merged one by one: a card reviewed on only one device keeps that review, one reviewed on both the later. */
export const mergeMemories = <M extends { lastReviewAt: number }>(
  versions: Versions<Readonly<Record<string, M>>>,
): Record<string, M> =>
  mergeRecords(versions, (local, remote) => (remote.lastReviewAt > local.lastReviewAt ? remote : local))

/**
 * Memory per card, keyed by card id (position and move). Shared by every course, so a
 * move learnt in one course counts as learnt in any other that reaches the position.
 */
export const memoryStore = createPersistentStore({
  key: 'openings.memory',
  cloud: true,
  version: 1,
  schema: z.record(z.string().min(1), memorySchema),
  fallback: {},
  merge: mergeMemories,
})

export const chapterKey = (courseId: string, chapterId: string): string => `${courseId}/${chapterId}`

/**
 * Chapters without questions (demos) played to their end, by `chapterKey`: they leave no card in the
 * memory, so this is what ticks them off in the course list.
 */
export const watchedStore = createPersistentStore({
  key: 'openings.watched',
  cloud: true,
  version: 1,
  schema: z.record(z.string().min(1), z.object({ at: z.number().int().nonnegative() })),
  fallback: {},
  merge: (versions) => mergeRecords(versions, later),
})

/** Choices for how many positions the trainer introduces per day, on top of due reviews. */
export const NEW_PER_DAY_OPTIONS = [5, 10, 15, 20, 30] as const

export interface OpeningSettings {
  newPerDay: (typeof NEW_PER_DAY_OPTIONS)[number]
  /** The coach reads his lines aloud; off is text only. */
  coachVoice: boolean
  /** Lessons move on by themselves once a line has been said (or read); off waits for Next. */
  autoContinue: boolean
}

const settingsSchema = z.object({
  newPerDay: z.literal(NEW_PER_DAY_OPTIONS),
  coachVoice: z.boolean(),
  autoContinue: z.boolean(),
}) satisfies z.ZodType<OpeningSettings>

/** v1 predates the coach's voice and v2 auto-continue; both start switched on. */
export function migrateSettings(data: unknown, fromVersion: number): unknown {
  if (typeof data !== 'object' || data === null) return undefined
  if (fromVersion === 1) return { ...data, coachVoice: true, autoContinue: true }
  if (fromVersion === 2) return { ...data, autoContinue: true }
  return undefined
}

export const openingSettingsStore = createPersistentStore({
  key: 'openings.settings',
  cloud: true,
  version: 3,
  schema: settingsSchema,
  fallback: { newPerDay: 10, coachVoice: true, autoContinue: true },
  migrate: migrateSettings,
})
