import { CLOUD_COLLECTIONS, travels } from '@/lib/storage/cloud'
import type { EnumerableStorage } from '@/lib/storage/legacyData'
import type { RecordCollection } from '@/lib/storage/names'
import { profileKeys } from '@/lib/storage/profileData'
import type { RecordBackend } from '@/lib/storage/recordStore'
import { ENTRIES_PART, reportStorageApplied } from '@/lib/storage/storageEvents'

/** The parts of a cloud save this version of the app knows; a part a newer version adds is left alone. */
export const CLOUD_PARTS: readonly string[] = [ENTRIES_PART, ...CLOUD_COLLECTIONS]

/** Part, then key: an item's stored text. */
export type PartItems = Map<string, Map<string, string>>

/** Part, then key: the text to write, or null to delete. */
export type PartChanges = ReadonlyMap<string, ReadonlyMap<string, string | null>>

/**
 * This profile's saved data as the sync sees it: key/value entries as their stored text, records as the JSON of their
 * stored envelope. Writes go straight to storage, around the stores, so applying the cloud's changes is never mistaken
 * for a change made here. The stores are told to read them at once: the page reloads after the sync, but what the
 * player does before then must build on the new values, not save the old ones over them.
 */
export interface LocalSave {
  /** Keys of the `entries` part kept outside the profile's storage, whose changes no store reports. */
  readonly outsideKeys?: readonly string[]
  read(): Promise<PartItems>
  apply(changes: PartChanges): Promise<void>
}

/**
 * An entry of the save kept somewhere other than the profile's own storage: the profile's details, which live in the
 * device's profile list. It is never deleted, since the profile it describes is still here.
 */
export interface OutsideEntry {
  read(): string
  write(text: string): void
}

export interface LocalStorageAccess {
  namespace: string
  storage: EnumerableStorage
  records: (collection: RecordCollection) => RecordBackend
  /** By key: entries of the `entries` part stored outside the profile's namespace. */
  outside?: Readonly<Record<string, OutsideEntry>>
}

const isCollection = (part: string): part is RecordCollection =>
  (CLOUD_COLLECTIONS as readonly string[]).includes(part)

export function localSave({ namespace, storage, records, outside = {} }: LocalStorageAccess): LocalSave {
  return {
    outsideKeys: Object.keys(outside),
    async read() {
      const items: PartItems = new Map()
      const entries = new Map<string, string>()
      for (const key of profileKeys(storage, namespace).filter(travels)) {
        const value = storage.getItem(`${namespace}:${key}`)
        if (value !== null) entries.set(key, value)
      }
      for (const [key, entry] of Object.entries(outside)) entries.set(key, entry.read())
      items.set(ENTRIES_PART, entries)
      await Promise.all(
        CLOUD_COLLECTIONS.map(async (collection) => {
          const stored = await records(collection).entries()
          items.set(collection, new Map(stored.map(([key, value]) => [key, JSON.stringify(value)])))
        }),
      )
      return items
    },
    async apply(changes) {
      for (const [key, value] of changes.get(ENTRIES_PART) ?? []) {
        if (!travels(key)) continue
        if (Object.hasOwn(outside, key)) {
          if (value !== null) outside[key]?.write(value)
          continue
        }
        if (value === null) storage.removeItem(`${namespace}:${key}`)
        else storage.setItem(`${namespace}:${key}`, value)
      }
      reportStorageApplied(ENTRIES_PART)
      await Promise.all(
        [...changes].map(async ([part, items]) => {
          if (!isCollection(part)) return
          const backend = records(part)
          const writes: [string, unknown][] = []
          const deletions: string[] = []
          for (const [key, value] of items) {
            if (value === null) deletions.push(key)
            else writes.push([key, JSON.parse(value)])
          }
          if (writes.length > 0) await backend.putMany(writes)
          await Promise.all(deletions.map((key) => backend.delete(key)))
          if (items.size > 0) reportStorageApplied(part)
        }),
      )
    },
  }
}
