import { z } from 'zod'
import { createPersistentStore } from '@/lib/storage/persistentStore'

/**
 * Where the profile stands with the welcome: `pending` until it has been finished or skipped,
 * or until the profile turned out to have history from before the welcome existed.
 */
export const WELCOME_STATUSES = ['pending', 'finished', 'skipped', 'existing'] as const
export type WelcomeStatus = (typeof WELCOME_STATUSES)[number]

const onboardingSchema = z.object({
  status: z.enum(WELCOME_STATUSES).catch('pending'),
  /** When the status last changed; null while pending. */
  at: z.number().int().nonnegative().nullable(),
  /** The Home card asking for a level was put away. */
  levelCardDismissed: z.boolean().catch(false),
})

export type OnboardingState = z.output<typeof onboardingSchema>

export const onboardingStore = createPersistentStore({
  key: 'onboarding',
  version: 1,
  schema: onboardingSchema,
  fallback: { status: 'pending', at: null, levelCardDismissed: false },
})
