/** The prefix of every name the app gives its browser storage. */
export const APP_ID = 'castle-vision'

/**
 * The project's former name (Kingmaker Chess). Data saved under it is moved to {@link APP_ID}
 * once, at startup; see legacyData.ts.
 */
export const LEGACY_APP_ID = 'kingmaker'

/** The first profile on a device. Its data keeps the plain names it had before profiles existed. */
export const DEFAULT_PROFILE_ID = 'default'

/** Key/value entry holding the device's profiles and which one is active, outside every profile. */
export const PROFILES_KEY = `${APP_ID}.profiles`

/** IndexedDB record collections kept per profile (see recordStore.ts), for backups and deletion. */
export const RECORD_COLLECTIONS = ['games', 'own-puzzles'] as const
export type RecordCollection = (typeof RECORD_COLLECTIONS)[number]

/**
 * The prefix of one profile's storage: key/value entries are `<namespace>:<key>`, IndexedDB
 * databases `<namespace>-<collection>`, and the blob database is named after the namespace.
 */
export const profileNamespace = (profileId: string): string =>
  profileId === DEFAULT_PROFILE_ID ? APP_ID : `${APP_ID}@${profileId}`

/** The active profile's id, read without any store so it can name every store. */
export function readActiveProfileId(storage: Pick<Storage, 'getItem'> | undefined): string {
  try {
    const raw = storage?.getItem(PROFILES_KEY)
    if (!raw) return DEFAULT_PROFILE_ID
    const parsed: unknown = JSON.parse(raw)
    const active =
      typeof parsed === 'object' && parsed !== null && 'data' in parsed
        ? (parsed.data as { active?: unknown } | null)?.active
        : undefined
    return typeof active === 'string' && /^[\w-]{1,64}$/.test(active) ? active : DEFAULT_PROFILE_ID
  } catch {
    return DEFAULT_PROFILE_ID
  }
}

const browserStorage = (): Storage | undefined => {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

/**
 * The active profile's namespace, fixed for the page's lifetime: switching profile reloads
 * the page, so no store ever mixes two profiles' data.
 */
export const STORAGE_NAMESPACE = profileNamespace(readActiveProfileId(browserStorage()))
