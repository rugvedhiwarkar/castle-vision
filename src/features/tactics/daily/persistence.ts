import { z } from 'zod'
import { mergeRecords } from '@/lib/storage/merges'
import { createPersistentStore } from '@/lib/storage/persistentStore'

const resultSchema = z.object({
  puzzleId: z.string().min(1),
  at: z.number().int().nonnegative(),
  marks: z.array(z.enum(['first', 'helped', 'shown'])).min(1),
})

/** Each day's result; a day's first one stands. */
export const dailyResultsStore = createPersistentStore({
  key: 'tactics.daily.results',
  cloud: true,
  version: 1,
  schema: z.record(z.iso.date(), resultSchema),
  fallback: {},
  // Days played on two devices add up; for a day played on both, the earlier result stands.
  merge: (versions) => mergeRecords(versions, (local, remote) => (remote.at < local.at ? remote : local)),
})
