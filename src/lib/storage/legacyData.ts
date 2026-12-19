import { inSequence } from '../sequence'
import { APP_ID, LEGACY_APP_ID } from './names'
import type { KeyValueStorage } from './persistentStore'

/**
 * Moves browser data saved under the project's former name to its current one: key/value
 * entries, the IndexedDB blob database and Cache Storage caches. Every step is idempotent
 * and never overwrites data already saved under the new name, so an interrupted move simply
 * resumes on the next start. Failures leave the old data in place and are only logged:
 * the app must start regardless.
 */

export type EnumerableStorage = KeyValueStorage & Pick<Storage, 'length' | 'key'>

/** `kingmaker:x` → `castle-vision:x`, for every key, then removes the old keys. */
export function moveKeyValueData(storage: EnumerableStorage): number {
  const prefix = `${LEGACY_APP_ID}:`
  const legacyKeys: string[] = []
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (key?.startsWith(prefix)) legacyKeys.push(key)
  }
  for (const key of legacyKeys) {
    const value = storage.getItem(key)
    const target = `${APP_ID}:${key.slice(prefix.length)}`
    if (value !== null && storage.getItem(target) === null) storage.setItem(target, value)
    storage.removeItem(key)
  }
  return legacyKeys.length
}

/** Renamed caches: former name → current name. */
export const RENAMED_CACHES: Readonly<Record<string, string>> = {
  [`${LEGACY_APP_ID}-models`]: `${APP_ID}-models`,
  [`${LEGACY_APP_ID}-explorer-v1`]: `${APP_ID}-explorer-v1`,
}

/** Copies each renamed cache's entries into the new cache, then deletes the old one. */
export async function moveCaches(cacheStorage: CacheStorage): Promise<void> {
  await inSequence(Object.entries(RENAMED_CACHES), async ([legacy, current]) => {
    if (!(await cacheStorage.has(legacy))) return
    const [from, to] = await Promise.all([cacheStorage.open(legacy), cacheStorage.open(current)])
    await inSequence(await from.keys(), async (request) => {
      const [existing, response] = await Promise.all([to.match(request), from.match(request)])
      if (!existing && response) await to.put(request, response)
    })
    await cacheStorage.delete(legacy)
  })
}

const BLOB_STORE = 'blobs'

const promised = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.addEventListener('success', () => resolve(request.result))
    request.addEventListener('error', () => reject(request.error ?? new Error('IndexedDB request failed')))
  })

/** Copies the former blob database's entries into the current one, then deletes it. */
export async function moveBlobDatabase(
  factory: IDBFactory,
  putIfAbsent: (key: string, blob: Blob) => Promise<void>,
): Promise<void> {
  // Opening a database that does not exist would create it, so check first.
  const known = await factory.databases()
  if (!known.some((info) => info.name === LEGACY_APP_ID)) return
  const db = await promised(factory.open(LEGACY_APP_ID))
  try {
    if (db.objectStoreNames.contains(BLOB_STORE)) {
      const store = db.transaction(BLOB_STORE, 'readonly').objectStore(BLOB_STORE)
      const [keys, values] = await Promise.all([promised(store.getAllKeys()), promised(store.getAll())])
      const entries = keys.flatMap((key, index) => {
        const value: unknown = values[index]
        return typeof key === 'string' && value instanceof Blob ? [[key, value] as const] : []
      })
      await inSequence(entries, ([key, blob]) => putIfAbsent(key, blob))
    }
  } finally {
    db.close()
  }
  await promised(factory.deleteDatabase(LEGACY_APP_ID))
}

const browserStorages = (): EnumerableStorage[] => {
  try {
    return [globalThis.localStorage, globalThis.sessionStorage].filter(Boolean)
  } catch {
    return []
  }
}

/** Moves all data saved under the former name. Never throws: failures are logged and retried next start. */
export async function moveLegacyData(putIfAbsent: (key: string, blob: Blob) => Promise<void>): Promise<void> {
  for (const storage of browserStorages()) {
    try {
      moveKeyValueData(storage)
    } catch (error) {
      console.error('Could not move saved settings to the new name', error)
    }
  }
  try {
    if ('caches' in globalThis) await moveCaches(caches)
  } catch (error) {
    console.error('Could not move cached files to the new name', error)
  }
  try {
    if (typeof indexedDB !== 'undefined' && 'databases' in indexedDB) {
      await moveBlobDatabase(indexedDB, putIfAbsent)
    }
  } catch (error) {
    console.error('Could not move saved pictures to the new name', error)
  }
}
