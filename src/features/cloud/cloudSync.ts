import { useSyncExternalStore } from 'react'
import { blobStoreFor } from '@/lib/storage/blobStore'
import { CLOUD_BLOB_PREFIX, isNewerItem, isNewerThan } from '@/lib/storage/cloud'
import { profileNamespace, readActiveProfileId, STORAGE_NAMESPACE } from '@/lib/storage/names'
import { backupFileName, downloadBlob } from '@/lib/download'
import { indexedDbBackend } from '@/lib/storage/recordStore'
import { ENTRIES_PART, onStorageChange, type StorageChange } from '@/lib/storage/storageEvents'
import { accountStore } from '@/features/community/accountStore'
import { profileHasProgress } from '@/features/onboarding/gate'
import {
  PROFILE_DETAILS_KEY,
  PROFILE_DETAILS_VERSION,
  profileDetailsText,
  withProfileDetails,
} from '@/features/profiles/details'
import { activeProfile, detailsOf } from '@/features/profiles/model'
import { profilesStore } from '@/features/profiles/persistence'
import { deviceKind, saveApi } from './api'
import { cloudSaveBackup, pruneBackups, storeBackup } from './backups'
import { createCloudController, type AccountAnswer, type CloudStatus } from './controller'
import { localSave } from './local'
import { pendingChangesStore, SYNC_STATE_KEY, syncStateStore, type PendingChanges } from './persistence'
import { syncOnce, type Bases, type SyncDeps, type SyncOutcome, type SyncRequest } from './sync'

/** The cloud sync wired to this browser: the account server, this profile's storage, and the page's events. */

const STARTUP_WAIT_MS = 3000
const FLUSH_MS = 1000

const profileId = (): string => readActiveProfileId(localStorage)

/** The common past's texts for the stores' merges, in the profile's blob store: they can run to a megabyte. */
const BASES_BLOB = `${CLOUD_BLOB_PREFIX}bases`

function syncDeps(): SyncDeps {
  const blobs = blobStoreFor(STORAGE_NAMESPACE)
  return {
    api: saveApi({ profileId: profileId(), device: deviceKind() }),
    local: localSave({
      namespace: STORAGE_NAMESPACE,
      storage: localStorage,
      records: (collection) => indexedDbBackend(collection),
      outside: {
        [PROFILE_DETAILS_KEY]: {
          read: () => profileDetailsText(profilesStore.get()),
          write: (text) => profilesStore.set((state) => withProfileDetails(state, text)),
        },
      },
    }),
    state: syncStateStore,
    changes: pendingChangesStore,
    merges: () => import('./storeMerges').then((module) => module.storeMerge),
    isNewer: (part, key, text) =>
      part === ENTRIES_PART && key === PROFILE_DETAILS_KEY
        ? isNewerThan(PROFILE_DETAILS_VERSION, text)
        : isNewerItem(part, key, text),
    bases: {
      async read() {
        const blob = await blobs.get(BASES_BLOB)
        if (!blob) return {}
        try {
          return JSON.parse(await blob.text()) as Bases
        } catch {
          // Unreadable texts only cost the merges their common past; the sync checks each against its fingerprint.
          return {}
        }
      },
      write: (bases) =>
        blobs.put(BASES_BLOB, new Blob([JSON.stringify(bases)], { type: 'application/json' })),
    },
    async keepBackup(lost, reason) {
      const now = Date.now()
      const kept = await storeBackup(blobs, lost, {
        profile: detailsOf(activeProfile(profilesStore.get())),
        reason,
        now,
      })
      const current = await pruneBackups(blobs, syncStateStore.refresh().backups, now)
      syncStateStore.set((state) => ({ ...state, backups: kept ? [...current, kept] : current }))
      return kept
    },
    now: () => Date.now(),
  }
}

/** One sync at a time across this profile's tabs, where the browser offers locks (all current ones do). */
function run(request: SyncRequest): Promise<SyncOutcome> {
  const sync = () => syncOnce(syncDeps(), request)
  return typeof navigator !== 'undefined' && 'locks' in navigator
    ? navigator.locks.request(`${STORAGE_NAMESPACE}:cloud-sync`, sync)
    : sync()
}

/** Changes noted in memory and written to storage together, so importing 600 games is not 600 writes of the list. */
let unflushed: PendingChanges = {}
let flushTimer: ReturnType<typeof setTimeout> | undefined

function flushChanges(): void {
  if (flushTimer !== undefined) clearTimeout(flushTimer)
  flushTimer = undefined
  const noted = unflushed
  unflushed = {}
  if (Object.keys(noted).length === 0) return
  const merged = { ...pendingChangesStore.refresh() }
  for (const [part, keys] of Object.entries(noted)) merged[part] = { ...merged[part], ...keys }
  pendingChangesStore.set(merged)
}

function recordChange({ part, key }: StorageChange, at: number): void {
  unflushed[part] = { ...unflushed[part], [key]: at }
  flushTimer ??= setTimeout(flushChanges, FLUSH_MS)
}

/** Another profile on this device whose sync is linked to `accountId`: one account syncs with one profile. */
function otherProfileWith(accountId: string): string | null {
  const { profiles } = profilesStore.get()
  for (const profile of profiles) {
    const namespace = profileNamespace(profile.id)
    if (namespace === STORAGE_NAMESPACE) continue
    try {
      const raw = localStorage.getItem(`${namespace}:${SYNC_STATE_KEY}`)
      const linked = raw ? (JSON.parse(raw) as { data?: { accountId?: unknown } }).data?.accountId : null
      if (linked === accountId) return profile.name
    } catch {
      // An unreadable entry links nothing.
    }
  }
  return null
}

export const cloudController = createCloudController({
  run,
  linkedAccount: () => syncStateStore.refresh().accountId,
  lastSyncedAt: () => syncStateStore.refresh().syncedAt,
  hasLocalProgress: profileHasProgress,
  cloudHasSave: async () =>
    (await saveApi({ profileId: profileId(), device: deviceKind() }).meta()).parts.length > 0,
  otherProfileWith,
  recordChange,
  flushChanges,
  reload: () => window.location.reload(),
  now: () => Date.now(),
  setTimer: (task, ms) => setTimeout(task, ms),
  clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
})

export const useCloudStatus = (): CloudStatus =>
  useSyncExternalStore(cloudController.subscribe, cloudController.status, cloudController.status)

const reloads = (result: SyncOutcome | null | 'late'): boolean =>
  result !== 'late' && result?.kind === 'synced' && result.applied

/**
 * Before the app renders: takes changes another device saved, if the cloud answers within three seconds, and reloads
 * so every store opens on them. Later than that, the app starts on what it has, and a late answer that changed
 * anything reloads the page as soon as it lands.
 */
export async function syncAtStartup(): Promise<'reloading' | 'continue'> {
  const { accountId } = syncStateStore.refresh()
  if (accountId === null) return 'continue'
  let late = false
  const sync = run({ accountId, canApply: () => !late }).catch(() => null)
  const timeout = new Promise<'late'>((resolve) => setTimeout(() => resolve('late'), STARTUP_WAIT_MS))
  const outcome = await Promise.race([sync, timeout])
  late = true
  if (reloads(outcome)) {
    window.location.reload()
    return 'reloading'
  }
  if (outcome === 'late') void sync.then((result) => reloads(result) && window.location.reload())
  return 'continue'
}

const answerOf = (id: string): AccountAnswer => {
  const state = accountStore.get(id)
  return state.phase === 'signed-in' ? { accountId: state.account.id, cloudSave: state.cloudSave } : null
}

/** Starts syncing for the active profile: follows its account, the stores' changes and the page's comings and goings. */
export function startCloudSync(): void {
  const id = profileId()
  let last: string | null | undefined
  const follow = () => {
    const state = accountStore.get(id)
    if (state.phase === 'loading') return
    const answer = answerOf(id)
    const signature = answer ? `${answer.accountId}:${answer.cloudSave}` : null
    if (signature === last) return
    last = signature
    cloudController.setAccount(answer)
  }
  accountStore.subscribe(follow)
  void accountStore.load(id)
  follow()

  onStorageChange(cloudController.noteChange)
  // The profile's details live in the device's profile list, which reports no changes of its own.
  let details = profileDetailsText(profilesStore.get())
  profilesStore.subscribe(() => {
    const next = profileDetailsText(profilesStore.get())
    if (next === details) return
    details = next
    cloudController.noteChange({ part: ENTRIES_PART, key: PROFILE_DETAILS_KEY })
  })
  // Hidden is the last moment a closing tab can be relied on to save; shown again, it checks for news.
  document.addEventListener('visibilitychange', () => {
    flushChanges()
    void cloudController.syncNow()
  })
  window.addEventListener('pagehide', flushChanges)
  window.addEventListener('online', () => void cloudController.syncNow())
}

/** Downloads what the account's cloud save holds, as a backup file of this profile. */
export async function downloadCloudSave(): Promise<void> {
  const now = Date.now()
  const backup = await cloudSaveBackup(
    saveApi({ profileId: profileId(), device: deviceKind() }),
    detailsOf(activeProfile(profilesStore.get())),
    now,
  )
  downloadBlob(
    backupFileName(backup.profile.name, new Date(now), '-cloud'),
    new Blob([JSON.stringify(backup)], { type: 'application/json' }),
  )
}
