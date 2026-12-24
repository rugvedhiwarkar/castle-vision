import type { z } from 'zod'
import type { RecordCollection } from './names'
import { ENTRIES_PART } from './storageEvents'

/**
 * Which saved data travels in a signed-in player's cloud save (docs/plans/accounts-and-cloud-save.md, Part 2). Every
 * store says so when it is made, so a store added later has to choose; the inventory test (cloud.test.ts) reads the
 * declarations collected here.
 */
export interface StoreDeclaration {
  kind: 'value' | 'records'
  /** The logical key, or the record collection's name. */
  key: string
  scope: 'profile' | 'device'
  cloud: boolean
  /** The version its envelopes are stored at. */
  version: number
  schema: z.ZodType
}

const declarations = new Map<string, StoreDeclaration>()

export function declareStore(declaration: StoreDeclaration): void {
  declarations.set(`${declaration.kind}:${declaration.key}`, declaration)
}

/** Every store made so far in this page or test run. */
export const declaredStores = (): StoreDeclaration[] => [...declarations.values()]

/** Whether `text`, a stored envelope, is of a newer version than `version`: saved by a newer app than this one. */
export function isNewerThan(version: number, text: string): boolean {
  // Read from the start of the text, since a game's whole analysis may follow; every store writes `v` first.
  const stored = /^\{"v":(\d+),/.exec(text)?.[1]
  return stored !== undefined && Number(stored) > version
}

/**
 * Whether an item of the cloud save is of a newer version than its store here reads. Only stores loaded in this page
 * can tell; one loaded later leaves such an entry alone itself (persistentStore.ts).
 */
export function isNewerItem(part: string, key: string, text: string): boolean {
  const store = declarations.get(part === ENTRIES_PART ? `value:${key}` : `records:${part}`)
  return store !== undefined && isNewerThan(store.version, text)
}

/** The sync's own bookkeeping, which describes this device's link to an account and never leaves the profile. */
export const SYNC_BOOKKEEPING_KEYS: ReadonlySet<string> = new Set(['cloud.sync', 'cloud.changes'])

/** The player's AI keys, the Lichess connection and a login in progress: never in the cloud save or a backup file. */
export const SECRET_KEYS: ReadonlySet<string> = new Set([
  'coach.settings',
  'lichess.auth',
  'lichess.pendingLogin',
])

/**
 * A profile's key/value entries that stay on this device: the secrets above, and the colours read from this device's background picture (which stays here too). The sync
 * reads this list rather than loading every store; the inventory test keeps it equal to the stores' declarations.
 */
export const DEVICE_ONLY_KEYS: ReadonlySet<string> = new Set([
  ...SECRET_KEYS,
  'ui.pictureTheme',
  // The sync's own bookkeeping: what this device last synced, and what changed here since.
  ...SYNC_BOOKKEEPING_KEYS,
])

/** The sync's blobs in a profile's blob store: kept backups and the merges' common past. */
export const CLOUD_BLOB_PREFIX = 'cloud-'

/** The record collections that travel; the inventory test keeps it equal to the collections' declarations. */
export const CLOUD_COLLECTIONS: readonly RecordCollection[] = ['games', 'own-puzzles']

/** Whether a profile's key/value entry goes into its cloud save. */
export const travels = (key: string): boolean => !DEVICE_ONLY_KEYS.has(key)
