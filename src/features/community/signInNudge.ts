import { z } from 'zod'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import type { AccountState } from './account'

/**
 * Home's invitation to sign in once a profile has progress worth keeping (docs/plans/accounts-and-cloud-save.md,
 * "Nudges"): never a wall, and "not now" keeps it away for a month.
 */

export const NUDGE_PAUSE_MS = 30 * 24 * 60 * 60 * 1000

export const signInNudgeStore = createPersistentStore({
  key: 'community.signInNudge',
  cloud: true,
  version: 1,
  schema: z.object({ dismissedAt: z.number().nullable() }),
  fallback: { dismissedAt: null },
})

export interface NudgeInput {
  account: AccountState
  /** The same trigger as asking the browser to keep the site's storage: training it would be a pity to lose. */
  hasProgress: boolean
  dismissedAt: number | null
  now: number
}

export const showSignInNudge = ({ account, hasProgress, dismissedAt, now }: NudgeInput): boolean =>
  hasProgress &&
  account.phase === 'signed-out' &&
  account.providers.length > 0 &&
  (dismissedAt === null || now - dismissedAt >= NUDGE_PAUSE_MS)
