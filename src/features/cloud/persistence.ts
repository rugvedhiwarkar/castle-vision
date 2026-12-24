import { z } from 'zod'
import {
  createPersistentStore,
  type KeyValueStorage,
  type PersistentStore,
} from '@/lib/storage/persistentStore'

/**
 * The sync's bookkeeping, per profile and kept on this device: which account and revision it last synced with, a
 * fingerprint of every item as of then, and when each item changed here since.
 */

const backupSchema = z.object({
  /** The blob holding it, in this profile's blob store. */
  key: z.string(),
  at: z.number(),
  items: z.number().int().nonnegative(),
  /** A version that lost when both devices changed the same thing, or one replaced when signing in. */
  reason: z.enum(['conflict', 'replaced']),
})

export type KeptBackup = z.output<typeof backupSchema>

const syncStateSchema = z.object({
  accountId: z.string().nullable(),
  revision: z.number().int().nonnegative(),
  /** Each part's revision as of the last sync: a part whose revision is unchanged need not be downloaded. */
  parts: z.record(z.string(), z.number().int().nonnegative()),
  /** Part, then key: the item's fingerprint and when it was saved, as of the last sync. */
  known: z.record(z.string(), z.record(z.string(), z.tuple([z.string(), z.number()]))),
  syncedAt: z.number().nullable(),
  backups: z.array(backupSchema),
  /** Signing in added this device's progress to the account's, and the player has not yet closed the message saying so. */
  joined: z.boolean().catch(false),
})

export type SyncState = z.output<typeof syncStateSchema>

export const NEVER_SYNCED: SyncState = {
  accountId: null,
  revision: 0,
  parts: {},
  known: {},
  syncedAt: null,
  backups: [],
  joined: false,
}

/** Storage is injectable so tests can give each pretend device its own. */
type StorageOption = { storage?: () => KeyValueStorage | undefined }

/** Read directly for other profiles on the device, to keep one account to one profile. */
export const SYNC_STATE_KEY = 'cloud.sync'

export const createSyncStateStore = (options: StorageOption = {}): PersistentStore<SyncState> =>
  createPersistentStore({
    key: SYNC_STATE_KEY,
    cloud: false,
    version: 1,
    schema: syncStateSchema,
    fallback: NEVER_SYNCED,
    ...options,
  })

export const syncStateStore = createSyncStateStore()

/** Part, then key: when this device last changed the item. */
const changesSchema = z.record(z.string(), z.record(z.string(), z.number()))

export type PendingChanges = z.output<typeof changesSchema>

export const createPendingChangesStore = (options: StorageOption = {}): PersistentStore<PendingChanges> =>
  createPersistentStore({
    key: 'cloud.changes',
    cloud: false,
    version: 1,
    schema: changesSchema,
    fallback: {},
    ...options,
  })

export const pendingChangesStore = createPendingChangesStore()
