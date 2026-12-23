import { z } from 'zod'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import { DAILY_MINUTES, DEFAULT_DAILY_MINUTES, FOCUS_AREAS } from './plan'

const settingsSchema = z.object({
  /** How long the owner means to train on a typical day. */
  minutes: z.literal(DAILY_MINUTES).catch(DEFAULT_DAILY_MINUTES),
  /** What the player asked to work on (in the welcome); empty for everything. */
  focus: z.array(z.enum(FOCUS_AREAS)).catch([]),
})

/** Version 2 added the focus areas, none chosen before. */
export const migratePlanSettings = (data: unknown, fromVersion: number): unknown =>
  fromVersion === 1 && typeof data === 'object' && data !== null ? { ...data, focus: [] } : undefined

export const planSettingsStore = createPersistentStore({
  key: 'plan.settings',
  cloud: true,
  version: 2,
  schema: settingsSchema,
  fallback: { minutes: DEFAULT_DAILY_MINUTES, focus: [] },
  migrate: migratePlanSettings,
})
