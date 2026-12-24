import type { z } from 'zod'
import { declareStore } from './cloud'
import { STORAGE_NAMESPACE } from './names'
import { onStorageApplied, reportStorageChange } from './storageEvents'

/**
 * A collection of validated, versioned records too large for localStorage (such as games
 * with their analysis), kept in IndexedDB and mirrored in memory for synchronous reads.
 * Like `createPersistentStore`, reading never throws: records that fail validation or
 * migration are skipped, so stored data can never crash the app.
 */

/** Where records live; injectable so the store's logic is tested without a browser. */
export interface RecordBackend {
  getAll(): Promise<unknown[]>
  /** Every stored value with its key, for backups. */
  entries(): Promise<[key: string, value: unknown][]>
  putMany(entries: readonly (readonly [key: string, value: unknown])[]): Promise<void>
  delete(key: string): Promise<void>
}

export interface RecordSnapshot<T> {
  status: 'loading' | 'ready' | 'error'
  records: readonly T[]
}

export interface RecordStore<T> {
  /** Current records; referentially stable until something changes. */
  get(): RecordSnapshot<T>
  subscribe(listener: () => void): () => void
  /** Reads the backend; called on first subscription, and again when another tab writes. */
  load(): Promise<void>
  find(id: string): T | undefined
  /** Inserts or replaces records by id. */
  put(records: readonly T[]): Promise<void>
  /** Applies `change` to the stored record with `id`, if there is one. */
  update(id: string, change: (record: T) => T): Promise<void>
  remove(id: string): Promise<void>
}

export interface RecordStoreOptions<S extends z.ZodType> {
  /** Names the collection (and its broadcast channel). */
  name: string
  /** Whether the records travel in the player's cloud save, record by record. */
  cloud: boolean
  /** Bump when the schema changes incompatibly; older records go through `migrate`. */
  version: number
  schema: S
  id: (record: z.output<S>) => string
  /** Upgrades a record written by an older version; return `undefined` to drop it. */
  migrate?: (data: unknown, fromVersion: number) => unknown
  backend: () => RecordBackend
  /** Display order of `records`. */
  order?: (a: z.output<S>, b: z.output<S>) => number
}

interface Envelope {
  v: number
  data: unknown
}

const isEnvelope = (value: unknown): value is Envelope =>
  typeof value === 'object' &&
  value !== null &&
  'v' in value &&
  typeof value.v === 'number' &&
  'data' in value

export function createRecordStore<S extends z.ZodType>({
  name,
  version,
  schema,
  id,
  migrate,
  backend,
  order,
  cloud,
}: RecordStoreOptions<S>): RecordStore<z.output<S>> {
  type T = z.output<S>
  declareStore({ kind: 'records', key: name, scope: 'profile', cloud, version, schema })
  const listeners = new Set<() => void>()
  let byId = new Map<string, T>()
  let snapshot: RecordSnapshot<T> = { status: 'loading', records: [] }
  let loading: Promise<void> | null = null
  /** The backend changed after the load under way may have read it. */
  let changedWhileLoading = false
  const channel =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(`${STORAGE_NAMESPACE}:${name}`)

  /** Tells other tabs to reload. A BroadcastChannel has no target origin, unlike window.postMessage. */
  // oxlint-disable-next-line unicorn/require-post-message-target-origin
  const announce = () => channel?.postMessage('changed')

  const publish = (status: RecordSnapshot<T>['status']) => {
    const records = [...byId.values()]
    snapshot = { status, records: order ? records.toSorted(order) : records }
    listeners.forEach((listener) => listener())
  }

  const decode = (raw: unknown): T | undefined => {
    if (!isEnvelope(raw) || raw.v > version) return undefined
    let data = raw.data
    if (raw.v < version) {
      if (!migrate) return undefined
      try {
        data = migrate(data, raw.v)
      } catch {
        return undefined
      }
      if (data === undefined) return undefined
    }
    const parsed = schema.safeParse(data)
    return parsed.success ? parsed.data : undefined
  }

  const load = (): Promise<void> => {
    loading ??= (async () => {
      try {
        let raws: unknown[]
        do {
          changedWhileLoading = false
          // oxlint-disable-next-line no-await-in-loop -- read again only because the last read is out of date
          raws = await backend().getAll()
        } while (changedWhileLoading)
        const next = new Map<string, T>()
        for (const raw of raws) {
          const record = decode(raw)
          if (record !== undefined) next.set(id(record), record)
        }
        byId = next
        publish('ready')
      } catch (error) {
        console.error(`Could not read ${name}`, error)
        publish('error')
      } finally {
        loading = null
      }
    })()
    return loading
  }

  /** Loads what changed outside this store, after any load under way. */
  const reload = () => {
    if (loading) changedWhileLoading = true
    else void load()
  }

  channel?.addEventListener('message', reload)
  if (cloud)
    onStorageApplied((part) => {
      if (part !== name) return
      announce()
      if (loading || snapshot.status !== 'loading') reload()
    })

  const report = (key: string) => {
    if (cloud) reportStorageChange({ part: name, key })
  }

  const write = async (records: readonly T[]) => {
    await backend().putMany(records.map((record) => [id(record), { v: version, data: record }] as const))
    for (const record of records) report(id(record))
    announce()
  }

  return {
    get: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      if (snapshot.status === 'loading' && !loading) void load()
      return () => listeners.delete(listener)
    },
    load,
    find: (key) => byId.get(key),
    async put(records) {
      if (records.length === 0) return
      for (const record of records) byId.set(id(record), record)
      publish(snapshot.status === 'loading' ? 'loading' : snapshot.status)
      await write(records)
    },
    async update(key, change) {
      const current = byId.get(key)
      if (current === undefined) return
      const next = change(current)
      byId.set(key, next)
      publish(snapshot.status)
      await write([next])
    },
    async remove(key) {
      if (!byId.delete(key)) return
      publish(snapshot.status)
      await backend().delete(key)
      report(key)
      announce()
    },
  }
}

/** An in-memory backend, for tests and for browsers without IndexedDB. */
export function memoryBackend(initial: Iterable<readonly [string, unknown]> = []): RecordBackend {
  const data = new Map(initial)
  return {
    getAll: async () => [...data.values()],
    entries: async () => [...data.entries()],
    putMany: async (entries) => {
      for (const [key, value] of entries) data.set(key, value)
    },
    delete: async (key) => {
      data.delete(key)
    },
  }
}

/**
 * An IndexedDB backend with one database per collection, so collections never share
 * (and never have to coordinate) a schema version.
 */
export function indexedDbBackend(collection: string, namespace = STORAGE_NAMESPACE): RecordBackend {
  const STORE = 'records'
  let database: Promise<IDBDatabase> | null = null

  const open = (): Promise<IDBDatabase> => {
    database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(`${namespace}-${collection}`, 1)
      request.addEventListener('upgradeneeded', () => request.result.createObjectStore(STORE))
      request.addEventListener('success', () => resolve(request.result))
      request.addEventListener('error', () => reject(request.error ?? new Error('IndexedDB is unavailable')))
    }).catch((error: unknown) => {
      database = null
      throw error
    })
    return database
  }

  const transact = async <R>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<R> | void,
  ): Promise<R | undefined> => {
    const db = await open()
    return new Promise<R | undefined>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = action(transaction.objectStore(STORE))
      // Settle once the transaction commits, so a write is durable when the promise resolves.
      transaction.addEventListener('complete', () => resolve(request ? request.result : undefined))
      transaction.addEventListener('error', () => reject(transaction.error ?? new Error('IndexedDB failed')))
      transaction.addEventListener('abort', () => reject(transaction.error ?? new Error('IndexedDB aborted')))
    })
  }

  return {
    getAll: async () => (await transact<unknown[]>('readonly', (store) => store.getAll())) ?? [],
    entries: async () => {
      const [keys, values] = await Promise.all([
        transact<IDBValidKey[]>('readonly', (store) => store.getAllKeys()),
        transact<unknown[]>('readonly', (store) => store.getAll()),
      ])
      return (keys ?? []).flatMap((key, index): [string, unknown][] =>
        typeof key === 'string' ? [[key, values?.[index]]] : [],
      )
    },
    putMany: async (entries) => {
      await transact('readwrite', (store) => {
        for (const [key, value] of entries) store.put(value, key)
      })
    },
    delete: async (key) => {
      await transact('readwrite', (store) => store.delete(key))
    },
  }
}
