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

type AppliedListener = (part: string) => void

const appliedListeners = new Set<AppliedListener>()

/** Hears of a part of the save the sync wrote straight to storage, around the stores holding it in memory. */
export function onStorageApplied(listener: AppliedListener): () => void {
  appliedListeners.add(listener)
  return () => appliedListeners.delete(listener)
}

export function reportStorageApplied(part: string): void {
  for (const listener of appliedListeners) listener(part)
}

/** The part of a cloud save holding key/value entries. */
export const ENTRIES_PART = 'entries'
