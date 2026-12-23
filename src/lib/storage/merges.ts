/**
 * Building blocks for a store's own merge (docs/plans/accounts-and-cloud-save.md, Part 2, "Store merges"): when this
 * device and the cloud both changed a store since they last synced, the store combines the two versions instead of the
 * later one replacing the earlier, so ordinary use on two devices never loses work.
 */

/**
 * The versions a merge sees: this device's, the cloud's, and both sides' common version as of their last sync, which
 * tells a deletion from an addition. `base` is undefined when there is no common past (a first sign-in's Combine
 * both), so whatever either side has survives.
 */
export interface Versions<T> {
  base: T | undefined
  local: T
  remote: T
}

export type StoreMerge<T> = (versions: Versions<T>) => T

/** Stored values come from the same code on every device, so equal values serialise alike. */
const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b)

/**
 * A record merged key by key: what only one side changed is taken from it (a deletion included), and a key both sides
 * changed goes to `pick`. A key one side changed and the other deleted is kept: a change outlives a deletion. Keys
 * keep this device's order, followed by the cloud's new ones.
 */
export function mergeRecords<V>(
  { base, local, remote }: Versions<Readonly<Record<string, V>>>,
  pick: (local: V, remote: V, base: V | undefined) => V,
): Record<string, V> {
  const merged: Record<string, V> = {}
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = Object.hasOwn(local, key) ? local[key] : undefined
    const r = Object.hasOwn(remote, key) ? remote[key] : undefined
    const b = base && Object.hasOwn(base, key) ? base[key] : undefined
    let value: V | undefined
    if (same(l, r)) value = l
    else if (base && same(l, b)) value = r
    else if (base && same(r, b)) value = l
    else value = l !== undefined && r !== undefined ? pick(l, r, b) : (l ?? r)
    if (value !== undefined) merged[key] = value
  }
  return merged
}

const byId = <E>(list: readonly E[], id: (item: E) => string): Record<string, E> => {
  const record: Record<string, E> = {}
  for (const item of list) record[id(item)] ??= item
  return record
}

/**
 * A list merged item by item, an item known by `id`: both sides' additions are kept, an item one side removed is
 * dropped, and an item both changed goes to `pick` (by default this device's). The result keeps this device's order,
 * followed by the cloud's new items; a store that orders its list sorts it again.
 */
export function mergeLists<E>(
  { base, local, remote }: Versions<readonly E[]>,
  id: (item: E) => string,
  pick: (local: E, remote: E, base: E | undefined) => E = (l) => l,
): E[] {
  return Object.values(
    mergeRecords({ base: base && byId(base, id), local: byId(local, id), remote: byId(remote, id) }, pick),
  )
}

/** The `limit` entries of `record` newest by `at`, oldest first, as the stores that keep the newest hold them. */
export const newestEntries = <V extends { at: number }>(
  record: Readonly<Record<string, V>>,
  limit: number,
): Record<string, V> =>
  Object.fromEntries(
    Object.entries(record)
      .toSorted(([, a], [, b]) => a.at - b.at)
      .slice(-limit),
  )

/** Of two timed versions, the later; this device's on a tie. */
export const later = <V extends { at: number }>(local: V, remote: V): V =>
  remote.at > local.at ? remote : local
