/**
 * Tells whoever listens (the cloud sync, docs/plans/accounts-and-cloud-save.md, Part 2) that a profile's saved data
 * travelling in the cloud save changed in this tab: which part of the save, which key, and when. Stores report their
 * own writes, so the sync never has to poll storage to notice a change.
 */

/** `entries` for key/value entries, otherwise the record collection's name. */
export interface StorageChange {
  part: string
  key: string
}

type Listener = (change: StorageChange) => void

const listeners = new Set<Listener>()

export function onStorageChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function reportStorageChange(change: StorageChange): void {
  for (const listener of listeners) {
    try {
      listener(change)
    } catch (error) {
      // A listener's failure must never stop the write that reported it.
      console.error('A storage change listener failed', error)
    }
  }
}

/** The part of a cloud save holding key/value entries. */
export const ENTRIES_PART = 'entries'
