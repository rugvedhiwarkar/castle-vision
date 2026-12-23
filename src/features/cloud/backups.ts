import type { BlobStore } from '@/lib/storage/blobStore'
import { CLOUD_BLOB_PREFIX } from '@/lib/storage/cloud'
import { BACKUP_FORMAT, type Backup, type BackupProfile } from '@/lib/storage/profileData'
import { ENTRIES_PART } from '@/lib/storage/storageEvents'
import { PROFILE_DETAILS_KEY, readProfileDetails } from '@/features/profiles/details'
import type { SaveApi } from './api'
import { decodePart } from './format'
import type { Lost } from './merge'
import type { KeptBackup } from './persistence'

/**
 * Versions the sync replaced, kept on this device for 30 days as ordinary backup files (docs/plans/
 * accounts-and-cloud-save.md, Part 2): downloaded from the Profile page, they restore as a profile of their own.
 */

export const BACKUP_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

const BLOB_PREFIX = `${CLOUD_BLOB_PREFIX}backup:`

/** A backup file holding the versions in `lost`, part by part. */
export function backupOf(
  lost: ReadonlyMap<string, readonly Lost[]>,
  profile: BackupProfile,
  now: number,
): Backup {
  const keyValues: Record<string, string> = {}
  const records: Record<string, [string, unknown][]> = {}
  for (const [part, versions] of lost) {
    for (const { key, value } of versions) {
      if (part === ENTRIES_PART) keyValues[key] = value
      else (records[part] ??= []).push([key, JSON.parse(value)])
    }
  }
  return { format: BACKUP_FORMAT, version: 1, exportedAt: now, profile, keyValues, records, blobs: [] }
}

/**
 * Everything the account's cloud save holds, as a backup file: the player's copy of what the server keeps
 * (docs/plans/accounts-and-cloud-save.md, Part 4), which restores as a profile of its own like any other backup.
 * The profile's details come from the save when it has them, otherwise from `fallback`.
 */
export async function cloudSaveBackup(api: SaveApi, fallback: BackupProfile, now: number): Promise<Backup> {
  const { parts } = await api.meta()
  const decoded = await Promise.all(
    parts.map(async ({ name }) => [name, await decodePart(await api.readPart(name))] as const),
  )
  const saved = new Map<string, Lost[]>()
  let details: string | undefined
  for (const [part, items] of decoded) {
    const versions: Lost[] = []
    for (const [key, { value }] of items) {
      if (part === ENTRIES_PART && key === PROFILE_DETAILS_KEY) details = value
      else versions.push({ key, side: 'remote', value })
    }
    saved.set(part, versions)
  }
  const fromSave = details === undefined ? null : readProfileDetails(details)
  return backupOf(saved, fromSave ? { ...fallback, ...fromSave } : fallback, now)
}

export async function storeBackup(
  blobs: BlobStore,
  lost: ReadonlyMap<string, readonly Lost[]>,
  { profile, reason, now }: { profile: BackupProfile; reason: KeptBackup['reason']; now: number },
): Promise<KeptBackup | null> {
  const items = [...lost.values()].reduce((total, versions) => total + versions.length, 0)
  if (items === 0) return null
  const key = `${BLOB_PREFIX}${now}`
  const backup = backupOf(lost, profile, now)
  await blobs.put(key, new Blob([JSON.stringify(backup)], { type: 'application/json' }))
  return { key, at: now, items, reason }
}

/** The backups still within their 30 days, and the blobs of the rest deleted. */
export async function pruneBackups(
  blobs: BlobStore,
  backups: readonly KeptBackup[],
  now: number,
): Promise<KeptBackup[]> {
  const expired = backups.filter((backup) => now - backup.at > BACKUP_DAYS * DAY_MS)
  await Promise.all(expired.map((backup) => blobs.delete(backup.key)))
  return backups.filter((backup) => !expired.includes(backup))
}

export const expiresAt = (backup: KeptBackup): number => backup.at + BACKUP_DAYS * DAY_MS
