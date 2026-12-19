import { z } from 'zod'
import { startOfDay } from '@/lib/time'
import { createPersistentStore } from '@/lib/storage/persistentStore'

const runSchema = z.object({
  /** Wall-clock time the run ended (epoch ms). */
  at: z.number().int().nonnegative(),
  score: z.number().int().nonnegative(),
  moves: z.number().int().nonnegative(),
  errors: z.number().int().nonnegative(),
  bestCombo: z.number().int().nonnegative(),
  durationMs: z.number().nonnegative(),
  highest: z.number().int().nullable(),
  /** Puzzles missed during the run; they become blunder puzzles. */
  missed: z.array(z.string().min(1)),
})

export type StormRun = z.output<typeof runSchema>

/** Runs kept, newest first. */
export const STORM_HISTORY_LIMIT = 500

export const stormRunsStore = createPersistentStore({
  key: 'tactics.storm.runs',
  version: 1,
  schema: z.array(runSchema).max(STORM_HISTORY_LIMIT),
  fallback: [],
})

export interface StormRecords {
  today: number | null
  allTime: number | null
  runs: number
}

/** Best scores today (local time) and ever. */
export function stormRecords(runs: readonly StormRun[], now: number): StormRecords {
  const today = startOfDay(now)
  const best = (list: readonly StormRun[]) =>
    list.length === 0 ? null : Math.max(...list.map((run) => run.score))
  return { today: best(runs.filter((run) => run.at >= today)), allTime: best(runs), runs: runs.length }
}
