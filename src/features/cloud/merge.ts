/**
 * Combining this device's progress with the cloud save, item by item (docs/plans/accounts-and-cloud-save.md, Part 2,
 * "Merging"). An item is one key/value entry or one record, held as the text it is stored as. The device remembers a
 * fingerprint of every item as of its last sync, which tells, for each item, which side changed it since.
 */

import type { Versions } from '@/lib/storage/merges'

/** One version of an item: its fingerprint, when it was saved, and its text where this side has it. */
export interface Version {
  hash: string
  savedAt: number
  /**
   * Absent where the item is known by fingerprint alone: the cloud's items in a part that did not change, and the
   * common past, which keeps its text only for items whose store merges them.
   */
  value?: string
}

/** What the merge keeps of an item: its text and when it was saved. */
export interface Kept {
  value: string
  savedAt: number
}

/**
 * How the two sides are combined. `merge` decides item by item. `join` does so at a first sign-in, where the two share
 * no past: the account's version stands where a store cannot combine both, since a new device's name, level and
 * settings are often only the defaults. `remote` and `local` replace one side with the other.
 */
export type Strategy = 'merge' | 'join' | 'remote' | 'local'

/**
 * A store's own way to combine two versions both sides changed, given their common version where known; undefined to
 * fall back on the later.
 */
export type Resolver = (key: string, versions: Versions<string>) => string | undefined

/** One store's merge of stored texts. */
export type TextMerge = (versions: Versions<string>) => string | undefined

export interface MergeInput {
  /** The fingerprints as of the last sync; empty when the two sides share no past. */
  base: ReadonlyMap<string, Version>
  local: ReadonlyMap<string, Version>
  remote: ReadonlyMap<string, Version>
  strategy?: Strategy
  resolve?: Resolver
  /** When a resolver's combined version is saved. */
  now: number
}

/** A version that lost to the other side, kept on the device as a backup. */
export interface Lost {
  key: string
  side: 'local' | 'remote'
  value: string
}

export interface MergeResult {
  merged: Map<string, Kept>
  /** What this device must write (text) or delete (null) to hold the merged items. */
  toApply: Map<string, string | null>
  /** Whether the cloud's part differs from the merged items, so it must be uploaded. */
  changedRemote: boolean
  lost: Lost[]
}

const ABSENT = ''

const hashOf = (version: Version | undefined) => version?.hash ?? ABSENT

const kept = (version: Version, side: string, key: string): Kept => {
  if (version.value === undefined) throw new Error(`The ${side} version of "${key}" has no text to keep.`)
  return { value: version.value, savedAt: version.savedAt }
}

/** Which side's version an item ends with, before any store's own merge. */
type Choice = { take: 'local' | 'remote' } | { take: 'both-changed' }

function choose(strategy: Strategy, base: string, local: string, remote: string): Choice {
  if (strategy === 'remote' || strategy === 'local') return { take: strategy }
  if (local === remote || remote === base) return { take: 'local' }
  if (local === base) return { take: 'remote' }
  return { take: 'both-changed' }
}

export function mergePart({
  base,
  local,
  remote,
  strategy = 'merge',
  resolve,
  now,
}: MergeInput): MergeResult {
  const merged = new Map<string, Kept>()
  const toApply = new Map<string, string | null>()
  const lost: Lost[] = []
  let changedRemote = false

  for (const key of new Set([...base.keys(), ...local.keys(), ...remote.keys()])) {
    const l = local.get(key)
    const r = remote.get(key)
    const same = hashOf(l) === hashOf(r)
    let choice = choose(strategy, hashOf(base.get(key)), hashOf(l), hashOf(r))
    let combined: Kept | undefined
    // Only a real disagreement keeps the beaten version: one side's change replacing an old version loses nothing.
    const disagreed = strategy === 'remote' || strategy === 'local' || choice.take === 'both-changed'

    if (choice.take === 'both-changed') {
      const ours = l && kept(l, 'local', key)
      const theirs = r && kept(r, 'remote', key)
      const value =
        ours && theirs
          ? resolve?.(key, { base: base.get(key)?.value, local: ours.value, remote: theirs.value })
          : undefined
      if (value !== undefined) combined = { value, savedAt: now }
      else if (strategy === 'join') choice = { take: 'remote' }
      else {
        // A deletion counts as saved when its side last synced the item; the later change wins, this device on a tie.
        const localTime = l?.savedAt ?? base.get(key)?.savedAt ?? 0
        choice = { take: localTime >= (r?.savedAt ?? 0) ? 'local' : 'remote' }
      }
    }

    if (combined) {
      merged.set(key, combined)
      if (combined.value !== l?.value) toApply.set(key, combined.value)
      if (combined.value !== r?.value) changedRemote = true
    } else if (choice.take === 'local') {
      // Equal on both sides: the cloud's time stands, so the next sync sees no difference.
      if (l)
        merged.set(key, { value: kept(l, 'local', key).value, savedAt: same && r ? r.savedAt : l.savedAt })
      if (!same) {
        changedRemote = true
        if (disagreed && r?.value !== undefined) lost.push({ key, side: 'remote', value: r.value })
      }
    } else {
      if (r) merged.set(key, kept(r, 'remote', key))
      if (!same) {
        toApply.set(key, r ? kept(r, 'remote', key).value : null)
        if (disagreed && l?.value !== undefined) lost.push({ key, side: 'local', value: l.value })
      }
    }
  }
  return { merged, toApply, changedRemote, lost }
}
