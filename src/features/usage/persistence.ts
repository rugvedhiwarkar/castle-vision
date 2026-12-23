import { z } from 'zod'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import { NEWCOMER_STEPS, NO_USAGE } from './model'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

/** Kept for the device, not a profile: the counts and the switch are about this device, whoever trains on it. */
export const usageStore = createPersistentStore({
  key: 'usage',
  cloud: false,
  scope: 'device',
  version: 1,
  schema: z.object({
    share: z.boolean().catch(true),
    firstWeek: day.nullable().catch(null),
    activeWeek: day.nullable().catch(null),
    newcomer: z
      .object({ firstDay: day, steps: z.array(z.enum(NEWCOMER_STEPS)) })
      .nullable()
      .catch(null),
    source: z.string().nullable().catch(null),
    days: z.record(day, z.record(z.string(), z.number().int().positive())).catch({}),
  }),
  fallback: NO_USAGE,
})
