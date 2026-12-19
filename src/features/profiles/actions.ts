import { useSyncExternalStore } from 'react'
import { blobStoreFor } from '@/lib/storage/blobStore'
import { profileNamespace, readActiveProfileId, STORAGE_NAMESPACE, PROFILES_KEY } from '@/lib/storage/names'
import {
  collectBackup,
  deleteProfileData,
  parseBackup,
  restoreBackup,
  type ProfileStorage,
} from '@/lib/storage/profileData'
import { indexedDbBackend } from '@/lib/storage/recordStore'
import {
  activeProfile,
  addProfile,
  AVATAR_COLORS,
  removeProfile,
  withActive,
  type AvatarColorId,
  type NewProfile,
  type ProfilesState,
} from './model'
import { welcomePath } from '@/features/onboarding/paths'
import { levelSchema, profilesStore } from './persistence'

/**
 * Profile operations that touch the browser: switching reloads the page so every store
 * reopens under the new profile's namespace; deleting a profile wipes its storage.
 */

export const useProfiles = (): ProfilesState =>
  useSyncExternalStore(profilesStore.subscribe, profilesStore.get, profilesStore.get)

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve()
    const request = indexedDB.deleteDatabase(name)
    // Blocked means another tab still has it open; it is deleted once that tab lets go.
    for (const event of ['success', 'error', 'blocked']) request.addEventListener(event, () => resolve())
  })
}

/** The browser storage of the profile with storage namespace `namespace`. */
function storageOf(namespace: string): ProfileStorage {
  return {
    storage: localStorage,
    records: (collection) => indexedDbBackend(collection, namespace),
    blobs: blobStoreFor(namespace),
    deleteDatabase,
  }
}

const reload = () => window.location.reload()

/** Switches profile, reopening the app at `to` or, without one, on the current page. */
export function switchProfile(id: string, to?: string): void {
  if (profileNamespace(id) === STORAGE_NAMESPACE) return
  profilesStore.set((state) => withActive(state, id))
  if (to === undefined) reload()
  else window.location.assign(to)
}

/** Adds a profile and switches to it, opening the welcome for its new owner. */
export function createProfile(input: NewProfile): void {
  const id = crypto.randomUUID()
  profilesStore.set((state) => addProfile(state, input, { id, now: Date.now() }))
  switchProfile(id, welcomePath('name'))
}

/** Removes a profile that is not in use, with all of its data. */
export async function deleteProfile(id: string): Promise<void> {
  profilesStore.set((state) => removeProfile(state, id))
  await deleteProfileData(profileNamespace(id), storageOf(profileNamespace(id)))
}

/** Downloads the active profile's data as one JSON file. */
export async function downloadBackup(): Promise<void> {
  const profile = activeProfile(profilesStore.get())
  const backup = await collectBackup(
    STORAGE_NAMESPACE,
    storageOf(STORAGE_NAMESPACE),
    { name: profile.name, color: profile.color, ratingGoal: profile.ratingGoal, level: profile.level },
    Date.now(),
  )
  const date = new Date().toISOString().slice(0, 10)
  const safeName = profile.name.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'profile'
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }))
  const link = Object.assign(document.createElement('a'), {
    href: url,
    download: `castle-vision-${safeName}-${date}.json`,
  })
  link.click()
  // Give the browser a moment to start the download before the link is revoked.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const isAvatarColor = (value: string): value is AvatarColorId =>
  AVATAR_COLORS.some((entry) => entry.id === value)

/**
 * Restores a backup file as a new profile, so nothing existing is ever overwritten, then
 * switches to it. Throws a readable error for files that are not backups.
 */
export async function restoreProfile(text: string): Promise<void> {
  const backup = parseBackup(text)
  const id = crypto.randomUUID()
  await restoreBackup(backup, profileNamespace(id), storageOf(profileNamespace(id)))
  const { name, color, ratingGoal, level } = backup.profile
  const knownLevel = levelSchema.safeParse(level)
  profilesStore.set((state) =>
    addProfile(
      state,
      {
        name,
        color: isAvatarColor(color) ? color : 'blue',
        ratingGoal,
        level: knownLevel.success ? knownLevel.data : null,
      },
      { id, now: Date.now() },
    ),
  )
  switchProfile(id)
}

/** A profile switch in another tab reloads this one too, so no tab writes into the wrong profile. */
export function bindProfileSwitches(): void {
  window.addEventListener('storage', (event) => {
    if (event.key !== PROFILES_KEY) return
    if (profileNamespace(readActiveProfileId(localStorage)) !== STORAGE_NAMESPACE) reload()
  })
}
