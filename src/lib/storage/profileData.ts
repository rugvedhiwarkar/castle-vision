import { z } from 'zod'
import type { BlobStore } from './blobStore'
import { CLOUD_BLOB_PREFIX, SECRET_KEYS, SYNC_BOOKKEEPING_KEYS } from './cloud'
import type { EnumerableStorage } from './legacyData'
import { RECORD_COLLECTIONS, type RecordCollection } from './names'
import type { RecordBackend } from './recordStore'

/**
 * Everything one profile has saved, wherever it lives: key/value entries, IndexedDB record
 * collections and blobs. Used to back a profile up to a file, restore it, and delete it.
 */

export interface ProfileStorage {
  storage: EnumerableStorage
  records: (collection: RecordCollection) => RecordBackend
  blobs: BlobStore
  /** Deletes an IndexedDB database by name. */
  deleteDatabase: (name: string) => Promise<void>
}

/** Keys of `namespace`'s key/value entries, without the namespace. */
export function profileKeys(storage: EnumerableStorage, namespace: string): string[] {
  const prefix = `${namespace}:`
  const keys: string[] = []
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (key?.startsWith(prefix)) keys.push(key.slice(prefix.length))
  }
  return keys
}

/** Removes every trace of a profile's data. */
export async function deleteProfileData(namespace: string, deps: ProfileStorage): Promise<void> {
  for (const key of profileKeys(deps.storage, namespace)) deps.storage.removeItem(`${namespace}:${key}`)
  await Promise.all([
    ...RECORD_COLLECTIONS.map((collection) => deps.deleteDatabase(`${namespace}-${collection}`)),
    deps.deleteDatabase(namespace),
  ])
}

export const BACKUP_FORMAT = 'castle-vision-backup'

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(1),
  exportedAt: z.number(),
  profile: z.object({
    name: z.string(),
    color: z.string(),
    ratingGoal: z.number().nullable(),
    /** Both checked by the profile store on restore; backups from before them have none. */
    avatar: z.unknown().optional(),
    level: z.unknown().optional(),
  }),
  /** Raw stored strings (versioned envelopes), so restoring needs no knowledge of each store. */
  keyValues: z.record(z.string(), z.string()),
  records: z.record(z.string(), z.array(z.tuple([z.string(), z.unknown()]))),
  blobs: z.array(z.object({ key: z.string(), type: z.string(), base64: z.string() })),
})

export type Backup = z.output<typeof backupSchema>
export type BackupProfile = Backup['profile']

/** Chunked, so large blobs never overflow the call stack. */
export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

export function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/**
 * A backup holds the player's progress, not this device's link to an account: restored as a new profile, a copy of the
 * link would sync a second profile with the same account. Nor does it hold the player's AI keys or Lichess token, since
 * the file may be passed on. Older files may still hold either, so restoring skips them too.
 */
const isProfileData = (key: string): boolean => !SYNC_BOOKKEEPING_KEYS.has(key) && !SECRET_KEYS.has(key)

export async function collectBackup(
  namespace: string,
  deps: ProfileStorage,
  profile: BackupProfile,
  now: number,
): Promise<Backup> {
  const keyValues: Record<string, string> = {}
  for (const key of profileKeys(deps.storage, namespace).filter(isProfileData)) {
    const value = deps.storage.getItem(`${namespace}:${key}`)
    if (value !== null) keyValues[key] = value
  }
  const records: Record<string, [string, unknown][]> = {}
  await Promise.all(
    RECORD_COLLECTIONS.map(async (collection) => {
      records[collection] = await deps.records(collection).entries()
    }),
  )
  const blobs = await Promise.all(
    (await deps.blobs.entries())
      .filter(([key]) => !key.startsWith(CLOUD_BLOB_PREFIX))
      .map(async ([key, blob]) => ({
        key,
        type: blob.type,
        base64: toBase64(new Uint8Array(await blob.arrayBuffer())),
      })),
  )
  return { format: BACKUP_FORMAT, version: 1, exportedAt: now, profile, keyValues, records, blobs }
}

export class BackupError extends Error {
  override name = 'BackupError'
}

/** Reads a backup file's text. Throws {@link BackupError} with a readable reason. */
export function parseBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new BackupError('This file is not a Castle Vision backup.')
  }
  const parsed = backupSchema.safeParse(data)
  if (!parsed.success) {
    const format = (data as { format?: unknown } | null)?.format
    throw new BackupError(
      format === BACKUP_FORMAT
        ? 'This backup was made by a newer version of Castle Vision, or is damaged.'
        : 'This file is not a Castle Vision backup.',
    )
  }
  return parsed.data
}

const isCollection = (name: string): name is RecordCollection =>
  (RECORD_COLLECTIONS as readonly string[]).includes(name)

/**
 * Writes a backup into `namespace`, which should be a fresh profile's. Each store still
 * validates and migrates what it reads, so an old or damaged entry can never crash the app.
 */
export async function restoreBackup(backup: Backup, namespace: string, deps: ProfileStorage): Promise<void> {
  for (const [key, value] of Object.entries(backup.keyValues))
    if (isProfileData(key)) deps.storage.setItem(`${namespace}:${key}`, value)
  await Promise.all(
    Object.entries(backup.records).map(([collection, entries]) =>
      isCollection(collection) && entries.length > 0 ? deps.records(collection).putMany(entries) : undefined,
    ),
  )
  await Promise.all(
    backup.blobs
      .filter(({ key }) => !key.startsWith(CLOUD_BLOB_PREFIX))
      .map(({ key, type, base64 }) => deps.blobs.put(key, new Blob([fromBase64(base64)], { type }))),
  )
}
