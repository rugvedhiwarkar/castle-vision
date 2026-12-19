/**
 * Binary files (such as an uploaded background image) in IndexedDB, which, unlike
 * localStorage, holds megabytes and stores Blobs natively. Every call fails soft:
 * without IndexedDB, reads return `null` and writes reject with a clear message.
 * Each profile has its own blob database, named after its storage namespace.
 */

import { STORAGE_NAMESPACE } from './names'

const STORE = 'blobs'

export interface BlobStore {
  get(key: string): Promise<Blob | null>
  put(key: string, blob: Blob): Promise<void>
  delete(key: string): Promise<void>
  /** Every stored blob with its key; empty when IndexedDB is unavailable. */
  entries(): Promise<[string, Blob][]>
}

const stores = new Map<string, BlobStore>()

function connect(factory: IDBFactory, name: string, version?: number): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    let gaveUp = false
    const request = factory.open(name, version)
    request.addEventListener('upgradeneeded', () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
    })
    request.addEventListener('success', () => {
      if (gaveUp) request.result.close()
      else resolve(request.result)
    })
    request.addEventListener('error', () => reject(request.error ?? new Error('IndexedDB is unavailable')))
    // Another tab holds the database open on code too old to let go of it.
    request.addEventListener('blocked', () => {
      gaveUp = true
      reject(new Error('Another tab is keeping the database open'))
    })
  })
}

/**
 * Opens the blob database at whatever version it has. The object store is only created
 * with a database, so one that exists without it (an interrupted setup, or anything that
 * opened the name first) would fail every write; it is repaired with a version upgrade.
 */
export async function openBlobDatabase(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  const db = await connect(factory, name)
  if (db.objectStoreNames.contains(STORE)) return db
  const next = db.version + 1
  db.close()
  return connect(factory, name, next)
}

/** The blob store of the profile whose storage namespace is `namespace`. */
export function blobStoreFor(namespace: string): BlobStore {
  const existing = stores.get(namespace)
  if (existing) return existing

  let database: Promise<IDBDatabase> | null = null
  const open = (): Promise<IDBDatabase> => {
    database ??= openBlobDatabase(indexedDB, namespace).then(
      (db) => {
        // Step aside when another tab repairs or deletes the database; the next call reopens it.
        db.addEventListener('versionchange', () => {
          db.close()
          database = null
        })
        return db
      },
      (error: unknown) => {
        database = null
        throw error
      },
    )
    return database
  }

  const run = async <T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const db = await open()
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = action(transaction.objectStore(STORE))
      // Resolve once the transaction commits, so a write is durable when the promise settles.
      transaction.addEventListener('complete', () => resolve(request.result))
      transaction.addEventListener('error', () =>
        reject(transaction.error ?? request.error ?? new Error('IndexedDB request failed')),
      )
      transaction.addEventListener('abort', () =>
        reject(transaction.error ?? new Error('IndexedDB transaction aborted')),
      )
    })
  }

  const store: BlobStore = {
    async get(key) {
      try {
        const value = await run<unknown>('readonly', (objects) => objects.get(key))
        return value instanceof Blob ? value : null
      } catch {
        return null
      }
    },
    async put(key, blob) {
      await run('readwrite', (objects) => objects.put(blob, key))
    },
    async delete(key) {
      await run('readwrite', (objects) => objects.delete(key))
    },
    async entries() {
      try {
        const [keys, values] = await Promise.all([
          run<IDBValidKey[]>('readonly', (objects) => objects.getAllKeys()),
          run<unknown[]>('readonly', (objects) => objects.getAll()),
        ])
        return keys.flatMap((key, index): [string, Blob][] => {
          const value = values[index]
          return typeof key === 'string' && value instanceof Blob ? [[key, value]] : []
        })
      } catch {
        return []
      }
    },
  }
  stores.set(namespace, store)
  return store
}

const active = (): BlobStore => blobStoreFor(STORAGE_NAMESPACE)

export const getBlob = (key: string): Promise<Blob | null> => active().get(key)

export const putBlob = (key: string, blob: Blob): Promise<void> => active().put(key, blob)

export const deleteBlob = (key: string): Promise<void> => active().delete(key)

/** Stores `blob` unless something is already saved under `key`. */
export async function putBlobIfAbsent(key: string, blob: Blob): Promise<void> {
  if (!(await getBlob(key))) await putBlob(key, blob)
}
