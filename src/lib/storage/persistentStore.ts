import type { z } from 'zod'
import { APP_ID, STORAGE_NAMESPACE } from './names'

/** The subset of the Web Storage API the store depends on; injectable for tests. */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export type Updater<T> = T | ((previous: T) => T)

/**
 * A typed, versioned, schema-validated value in key/value storage, exposed as an
 * external store (compatible with React's `useSyncExternalStore`).
 */
export interface PersistentStore<T> {
  readonly key: string
  /** Current value. Referentially stable until the value changes. */
  get(): T
  set(update: Updater<T>): void
  reset(): void
  subscribe(listener: () => void): () => void
}

export interface PersistentStoreOptions<S extends z.ZodType> {
  /** Logical key; namespaced automatically. */
  key: string
  /** Bump when the schema changes incompatibly; older data goes through `migrate`. */
  version: number
  schema: S
  fallback: z.output<S>
  /** Upgrades data written by an older schema version. Return `undefined` to discard it. */
  migrate?: (data: unknown, fromVersion: number) => unknown
  storage?: () => KeyValueStorage | undefined
  /**
   * `profile` (the default) keeps the value per profile; `device` shares it across profiles,
   * for the few values that describe the device rather than the player.
   */
  scope?: 'profile' | 'device'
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

const browserStorage = (): KeyValueStorage | undefined => {
  try {
    return globalThis.localStorage
  } catch {
    // Accessing localStorage throws when storage is disabled (e.g. sandboxed iframes).
    return undefined
  }
}

/**
 * Reads never throw: unavailable storage, corrupt JSON, unknown versions and schema
 * violations all resolve to `fallback`, so persisted data can never crash the app.
 * Changes made in other tabs are picked up through the `storage` event.
 */
export function createPersistentStore<S extends z.ZodType>({
  key,
  version,
  schema,
  fallback,
  migrate,
  storage = browserStorage,
  scope = 'profile',
}: PersistentStoreOptions<S>): PersistentStore<z.output<S>> {
  type T = z.output<S>
  const storageKey = scope === 'device' ? `${APP_ID}.${key}` : `${STORAGE_NAMESPACE}:${key}`
  const listeners = new Set<() => void>()
  let cache: { value: T } | undefined

  const load = (): T => {
    try {
      const raw = storage()?.getItem(storageKey)
      if (raw == null) return fallback
      const parsed: unknown = JSON.parse(raw)
      if (!isEnvelope(parsed)) return fallback
      const data = parsed.v === version ? parsed.data : migrate?.(parsed.data, parsed.v)
      if (data === undefined) return fallback
      const result = schema.safeParse(data)
      return result.success ? result.data : fallback
    } catch {
      return fallback
    }
  }

  const persist = (value: T) => {
    try {
      storage()?.setItem(storageKey, JSON.stringify({ v: version, data: value } satisfies Envelope))
    } catch (error) {
      // Quota exceeded or storage disabled: the value lives in memory for this session.
      console.error(`Failed to persist "${storageKey}"`, error)
    }
  }

  const emit = () => listeners.forEach((listener) => listener())

  const get = (): T => (cache ??= { value: load() }).value

  const onStorageEvent = (event: StorageEvent) => {
    if (event.key !== storageKey && event.key !== null) return
    cache = undefined
    emit()
  }

  return {
    key: storageKey,
    get,
    set(update) {
      const previous = get()
      const next = typeof update === 'function' ? (update as (previous: T) => T)(previous) : update
      if (Object.is(next, previous)) return
      cache = { value: next }
      persist(next)
      emit()
    },
    reset() {
      try {
        storage()?.removeItem(storageKey)
      } catch {
        // Nothing to remove when storage is unavailable.
      }
      cache = { value: fallback }
      emit()
    },
    subscribe(listener) {
      if (listeners.size === 0 && typeof window !== 'undefined') {
        window.addEventListener('storage', onStorageEvent)
      }
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0 && typeof window !== 'undefined') {
          window.removeEventListener('storage', onStorageEvent)
        }
      }
    },
  }
}
