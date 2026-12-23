import { z } from 'zod'
import { createPersistentStore } from '@/lib/storage/persistentStore'

/** About the device, not a profile: one signed-in profile opens the app for a child's profile beside it. */
export const entryStore = createPersistentStore({
  key: 'entry',
  cloud: false,
  scope: 'device',
  version: 1,
  schema: z.object({
    /** Profiles whose last known answer from the account server was "signed in". */
    signedIn: z.array(z.string()).catch([]),
    /** Until when this device stays open without an account; null until the app has worked it out. */
    openUntil: z.number().nullable().catch(null),
  }),
  fallback: { signedIn: [], openUntil: null },
})
