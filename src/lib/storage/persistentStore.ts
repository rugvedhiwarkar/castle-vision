import type { z } from 'zod'
import { declareStore, isNewerThan } from './cloud'
import type { StoreMerge, Versions } from './merges'
import { APP_ID, STORAGE_NAMESPACE } from './names'
import { ENTRIES_PART, onStorageApplied, reportStorageChange } from './storageEvents'

/** The subset of the Web Storage API the store depends on; injectable for tests. */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export type Updater<T> = T | ((previous: T) => T)

/**
 * A typed, versioned, schema-validated value in key/value storage, exposed as an
 * external store (compatible with React's `useSyncExternalStore`).
 */
export interface PersistentStore<T> {
  readonly key: string
  /** The logical key, as the cloud save names the entry. */
  readonly name: string
  /** Current value. Referentially stable until the value changes. */
  get(): T
  set(update: Updater<T>): void
  /** The value as storage holds it now, for a reader that must not trust what another tab may have changed. */
  refresh(): T
  reset(): void
  subscribe(listener: () => void): () => void
  /**
   * The store's own merge of two stored texts both sides changed, for the cloud sync; undefined when either cannot be
   * read, so the later version wins. Present only on stores given a `merge`.
   */
  readonly merge?: (versions: Versions<string>) => string | undefined
}

export interface PersistentStoreOptions<S extends z.ZodType> {
  /** Logical key; namespaced automatically. */
  key: string
  /** Bump when the schema changes incompatibly; older data goes through `migrate`. */
  version: number
  schema: S
  fallback: z.output<S>
  /**
   * Whether the value travels in the player's cloud save. `false` for secrets (keys, tokens) and for what describes
   * this device rather than the player; listed in DEVICE_ONLY_KEYS (cloud.ts).
   */
  cloud: boolean
  /** Upgrades data written by an older schema version. Return `undefined` to discard it. */
  migrate?: (data: unknown, fromVersion: number) => unknown
  storage?: () => KeyValueStorage | undefined
  /**
   * `profile` (the default) keeps the value per profile; `device` shares it across profiles,
   * for the few values that describe the device rather than the player.
   */
  scope?: 'profile' | 'device'
  /**
   * How two devices' versions combine when both changed the value since they last synced (see ./merges). Without one,
   * the later version wins and the other is kept as a backup.
   */
  merge?: StoreMerge<z.output<S>>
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
 * Changes made in other tabs are picked up through the `storage` event while anyone listens, and by reading
 * storage again otherwise and before every write, so a tab never saves an old value over another tab's work.
 * A value a newer version of the app saved is never written over: changes then last only as long as the page.
 */
export function createPersistentStore<S extends z.ZodType>({
  key,
  version,
  schema,
  fallback,
  migrate,
  storage = browserStorage,
  scope = 'profile',
  cloud,
  merge,
}: PersistentStoreOptions<S>): PersistentStore<z.output<S>> {
  type T = z.output<S>
  declareStore({ kind: 'value', key, scope, cloud, version, schema })
  const storageKey = scope === 'device' ? `${APP_ID}.${key}` : `${STORAGE_NAMESPACE}:${key}`
  const listeners = new Set<() => void>()
  /** The value, and the text storage held when it was read or written. */
  let cache: { value: T; raw: string | null } | undefined

  /** The value stored as `raw`, or undefined when it cannot be read. */
  const decode = (raw: string): T | undefined => {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!isEnvelope(parsed)) return undefined
      const data = parsed.v === version ? parsed.data : migrate?.(parsed.data, parsed.v)
      if (data === undefined) return undefined
      const result = schema.safeParse(data)
      return result.success ? result.data : undefined
    } catch {
      return undefined
    }
  }

  const encode = (value: T): string => JSON.stringify({ v: version, data: value } satisfies Envelope)

  const read = (): string | null => {
    try {
      return storage()?.getItem(storageKey) ?? null
    } catch {
      return null
    }
  }

  /** The value as storage holds it now: the cached one, the very same object, while the stored text is unchanged. */
  const current = (): T => {
    const raw = read()
    if (!cache || cache.raw !== raw)
      cache = { value: raw === null ? fallback : (decode(raw) ?? fallback), raw }
    return cache.value
  }

  const mergeText =
    merge &&
    (({ base, local, remote }: Versions<string>): string | undefined => {
      const ours = decode(local)
      const theirs = decode(remote)
      if (ours === undefined || theirs === undefined) return undefined
      return encode(
        merge({ base: base === undefined ? undefined : decode(base), local: ours, remote: theirs }),
      )
    })

  const persist = (value: T) => {
    try {
      storage()?.setItem(storageKey, encode(value))
    } catch (error) {
      // Quota exceeded or storage disabled: the value lives in memory for this session.
      console.error(`Failed to persist "${storageKey}"`, error)
    }
  }

  const emit = () => listeners.forEach((listener) => listener())
  const travels = cloud && scope === 'profile'
  const report = () => {
    if (travels) reportStorageChange({ part: ENTRIES_PART, key })
  }

  /** With no listener, no `storage` event is heard either, so only storage knows. */
  const get = (): T => (cache && listeners.size > 0 ? cache.value : current())

  const onStorageEvent = (event: StorageEvent) => {
    if (event.key !== storageKey && event.key !== null) return
    cache = undefined
    emit()
  }

  if (travels)
    onStorageApplied((part) => {
      if (part !== ENTRIES_PART || !cache) return
      const before = cache
      current()
      if (cache !== before) emit()
    })

  return {
    key: storageKey,
    name: key,
    ...(mergeText ? { merge: mergeText } : {}),
    get,
    set(update) {
      const previous = current()
      const next = typeof update === 'function' ? (update as (previous: T) => T)(previous) : update
      if (Object.is(next, previous)) return
      const stored = read()
      const newer = stored !== null && isNewerThan(version, stored)
      if (!newer) persist(next)
      cache = { value: next, raw: read() }
      if (!newer) report()
      emit()
    },
    refresh() {
      cache = undefined
      return get()
    },
    reset() {
      try {
        storage()?.removeItem(storageKey)
      } catch {
        // Nothing to remove when storage is unavailable.
      }
      cache = { value: fallback, raw: read() }
      report()
      emit()
    },
    subscribe(listener) {
      if (listeners.size === 0 && typeof window !== 'undefined') {
        // Another tab may have changed it while no one here was listening.
        if (cache) current()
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
