import type { PersistentStore } from '@/lib/storage/persistentStore'
import type { SaveApi, SaveMeta } from './api'
import { decodePart, encodePart, fingerprint, SaveFormatError } from './format'
import { ENTRIES_PART } from '@/lib/storage/storageEvents'
import { CLOUD_PARTS, type LocalSave, type PartItems } from './local'
import { mergePart, type Lost, type MergeResult, type Strategy, type TextMerge, type Version } from './merge'
import type { KeptBackup, PendingChanges, SyncState } from './persistence'

/**
 * One sync (docs/plans/accounts-and-cloud-save.md, Part 2): ask the cloud which parts changed, download only those,
 * merge every part with this device's items, write the merged items here, upload the parts the cloud lacks, and
 * remember the result as the next sync's common past. A write refused because another device saved meanwhile starts
 * the sync again from the cloud's newer save.
 */

export interface SyncDeps {
  api: SaveApi
  local: LocalSave
  state: PersistentStore<SyncState>
  changes: PersistentStore<PendingChanges>
  /** Keeps beaten versions on the device; returns what to list on the Profile page. */
  keepBackup: (
    lost: ReadonlyMap<string, readonly Lost[]>,
    reason: KeptBackup['reason'],
  ) => Promise<KeptBackup | null>
  /** The stores' own merges by part and key, loaded only when a sync has to merge. */
  merges?: () => Promise<MergeLookup>
  /** Whether an item was saved by a newer version of the app than this one, which must then leave the save alone. */
  isNewer?: (part: string, key: string, text: string) => boolean
  /** The common past's text of every item a store merges, kept between syncs. */
  bases?: BaseStore
  now: () => number
}

export type MergeLookup = (part: string, key: string) => TextMerge | undefined

/** Part, then key: an item's text as of the last sync. */
export type Bases = Record<string, Record<string, string>>

/**
 * A store's merge needs the common past to tell what each side added since (two devices' play counts add up only
 * then); the sync's fingerprints cannot give it back, so the texts of merged items are kept here.
 */
export interface BaseStore {
  read(): Promise<Bases>
  write(bases: Bases): Promise<void>
}

export interface SyncRequest {
  accountId: string
  strategy?: Strategy
  /** Whether this device may take the cloud's changes now: only before the app renders, or when the player asks. */
  canApply: () => boolean
}

export type SyncOutcome =
  | { kind: 'synced'; applied: boolean }
  /** The cloud has changes this page can only take by reloading: the Load bar. */
  | { kind: 'needs-load' }
  /** The server's session belongs to another account than the one asked for. */
  | { kind: 'other-account' }
  /** Other devices kept saving while this one merged; the next sync catches up. */
  | { kind: 'busy' }

const ATTEMPTS = 3

const knownVersions = (known: SyncState['known'][string] | undefined): Map<string, Version> =>
  new Map(Object.entries(known ?? {}).map(([key, [hash, savedAt]]) => [key, { hash, savedAt }]))

const revisionsOf = (meta: SaveMeta): SyncState['parts'] =>
  Object.fromEntries(meta.parts.map((part) => [part.name, part.revision]))

/** `base` with the kept texts whose fingerprint still matches: a text from any other sync is ignored. */
async function withTexts(base: Map<string, Version>, texts: Readonly<Record<string, string>> = {}) {
  await Promise.all(
    Object.entries(texts).map(async ([key, value]) => {
      const known = base.get(key)
      if (known && known.hash === (await fingerprint(value))) base.set(key, { ...known, value })
    }),
  )
  return base
}

async function withFingerprints(items: ReadonlyMap<string, { value: string; savedAt: number }>) {
  const versions = new Map<string, Version>()
  await Promise.all(
    [...items].map(async ([key, item]) =>
      versions.set(key, { ...item, hash: await fingerprint(item.value) }),
    ),
  )
  return versions
}

/** The texts of the items a store merges, as the next sync's common past keeps them. */
function mergedTexts(
  parts: Iterable<readonly [string, ReadonlyMap<string, { value?: string }>]>,
  mergeOf: MergeLookup,
): Bases {
  const bases: Bases = {}
  for (const [part, items] of parts) {
    const texts = [...items].flatMap(([key, { value }]) =>
      value !== undefined && mergeOf(part, key) !== undefined ? [[key, value] as const] : [],
    )
    if (texts.length > 0) bases[part] = Object.fromEntries(texts)
  }
  return bases
}

/** The versions of a part's items, as the next sync's common past keeps them. */
const knownOf = (items: ReadonlyMap<string, Version>): SyncState['known'][string] =>
  Object.fromEntries([...items].map(([key, { hash, savedAt }]) => [key, [hash, savedAt]]))

/** Whether the entries kept outside the profile's storage are as last synced: no store reports their changes. */
async function outsideUnchanged(local: LocalSave, items: PartItems, state: SyncState): Promise<boolean> {
  const entries = items.get(ENTRIES_PART)
  const known = state.known[ENTRIES_PART] ?? {}
  const same = await Promise.all(
    (local.outsideKeys ?? []).map(async (key) => {
      const value = entries?.get(key)
      return value === undefined ? known[key] === undefined : known[key]?.[0] === (await fingerprint(value))
    }),
  )
  return same.every(Boolean)
}

/** Refused because the save, or this device, changed meanwhile; `applied` once the cloud's changes were taken in. */
interface Stale {
  kind: 'stale'
  applied: boolean
}

export async function syncOnce(deps: SyncDeps, request: SyncRequest): Promise<SyncOutcome> {
  let applied = false
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    // Once the cloud's changes are in, the two have a common past: combining from scratch would count them twice.
    const next: SyncRequest = applied ? { ...request, strategy: 'merge' } : request
    // oxlint-disable-next-line no-await-in-loop -- each attempt starts from the save the last one was refused by
    const outcome = await attemptSync(deps, next)
    if (outcome.kind === 'synced') return { kind: 'synced', applied: applied || outcome.applied }
    if (outcome.kind !== 'stale') return outcome
    applied ||= outcome.applied
  }
  return { kind: 'busy' }
}

async function attemptSync(deps: SyncDeps, request: SyncRequest): Promise<SyncOutcome | Stale> {
  const { api, local, now } = deps
  const strategy = request.strategy ?? 'merge'
  const meta = await api.meta()
  if (meta.account !== undefined && meta.account !== request.accountId) return { kind: 'other-account' }

  // Read afresh: another tab may have synced since this one last looked.
  const state = deps.state.refresh()
  const linked = state.accountId === request.accountId && strategy === 'merge'
  const snapshotAt = now()
  const localItems = await local.read()
  const pending = deps.changes.refresh()
  // Nothing changed on either side since the last sync: no need to fingerprint every item.
  if (
    linked &&
    meta.revision === state.revision &&
    Object.keys(pending).length === 0 &&
    (await outsideUnchanged(local, localItems, state))
  )
    return { kind: 'synced', applied: false }
  const remoteRevisions = new Map(meta.parts.map((part) => [part.name, part.revision]))
  const mergeOf: MergeLookup = (await deps.merges?.()) ?? (() => undefined)
  let bases = linked && deps.bases ? await deps.bases.read() : {}

  const results = new Map<string, MergeResult>()
  const remotes = new Map<string, ReadonlyMap<string, Version>>()
  await Promise.all(
    CLOUD_PARTS.map(async (part) => {
      const remoteRevision = remoteRevisions.get(part)
      // A part synced before and gone now was emptied from the account, not deleted item by item: it is uploaded again.
      const emptied = remoteRevision === undefined && state.parts[part] !== undefined
      const base =
        linked && !emptied
          ? await withTexts(knownVersions(state.known[part]), bases[part])
          : new Map<string, Version>()
      const remote =
        remoteRevision === undefined
          ? new Map<string, Version>()
          : linked && state.parts[part] === remoteRevision
            ? base
            : await withFingerprints(await decodePart(await api.readPart(part)))
      const localVersions = new Map<string, Version>()
      await Promise.all(
        [...(localItems.get(part) ?? [])].map(async ([key, value]) => {
          const hash = await fingerprint(value)
          const known = base.get(key)
          const savedAt = known?.hash === hash ? known.savedAt : (pending[part]?.[key] ?? snapshotAt)
          localVersions.set(key, { hash, savedAt, value })
        }),
      )
      for (const [key, { value }] of [...localVersions, ...remote])
        if (value !== undefined && deps.isNewer?.(part, key, value))
          throw new SaveFormatError('The save holds progress from a newer version of Castle Vision.')
      remotes.set(part, remote)
      results.set(
        part,
        mergePart({
          base,
          local: localVersions,
          remote,
          strategy,
          now: snapshotAt,
          resolve: (key, versions) => mergeOf(part, key)?.(versions),
        }),
      )
    }),
  )

  const toApply = new Map([...results].map(([part, result]) => [part, result.toApply] as const))
  const applying = [...toApply.values()].some((changes) => changes.size > 0)
  if (applying && !request.canApply()) return { kind: 'needs-load' }

  const lost = new Map([...results].map(([part, result]) => [part, result.lost] as const))
  await deps.keepBackup(lost, strategy === 'merge' ? 'conflict' : 'replaced')
  if (applying) {
    // Something the player did since the items were read would be written over: merge again with it.
    const latestItems = await local.read()
    for (const [part, changes] of toApply)
      for (const key of changes.keys())
        if (latestItems.get(part)?.get(key) !== localItems.get(part)?.get(key))
          return { kind: 'stale', applied: false }
    await local.apply(toApply)
    // This device now holds everything the cloud had, so that is the common past from here on, even if the upload
    // below fails: merged against the old one again, the cloud's additions would count twice. Revision 0 keeps the
    // next sync from taking this device for up to date.
    if (deps.bases) {
      bases = mergedTexts(remotes, mergeOf)
      await deps.bases.write(bases)
    }
    const before = deps.state.refresh()
    deps.state.set({
      ...before,
      accountId: request.accountId,
      revision: 0,
      parts: revisionsOf(meta),
      known: Object.fromEntries([...remotes].map(([part, items]) => [part, knownOf(items)])),
      joined: strategy === 'join' || before.joined,
    })
  }

  let latest: SaveMeta = meta
  for (const part of CLOUD_PARTS) {
    const result = results.get(part)
    if (!result?.changedRemote) continue
    // oxlint-disable-next-line no-await-in-loop -- each write names the revision the one before it made
    const written = await api.writePart(part, await encodePart(result.merged), latest.revision)
    if (!written) return { kind: 'stale', applied: applying }
    latest = written
    // The part is common past from here on too, in case a later one fails and another device builds on this one.
    if (linked || applying) {
      if (deps.bases) {
        bases = { ...bases, ...mergedTexts([[part, result.merged]], mergeOf) }
        // oxlint-disable-next-line no-await-in-loop -- kept before the next part can fail
        await deps.bases.write(bases)
      }
      const revision = revisionsOf(written)[part]
      // oxlint-disable-next-line no-await-in-loop -- as above
      const known = knownOf(await withFingerprints(result.merged))
      deps.state.set((current) => ({
        ...current,
        revision: 0,
        ...(revision === undefined ? {} : { parts: { ...current.parts, [part]: revision } }),
        known: { ...current.known, [part]: known },
      }))
    }
  }

  if (deps.bases) {
    const kept = mergedTexts(
      [...results].map(([part, result]) => [part, result.merged] as const),
      mergeOf,
    )
    if (JSON.stringify(kept) !== JSON.stringify(bases)) await deps.bases.write(kept)
  }

  const known: SyncState['known'] = {}
  await Promise.all(
    [...results].map(async ([part, result]) => {
      const entries = await Promise.all(
        [...result.merged].map(
          async ([key, item]) =>
            [key, [await fingerprint(item.value), item.savedAt] as [string, number]] as const,
        ),
      )
      known[part] = Object.fromEntries(entries)
    }),
  )
  const current = deps.state.refresh()
  deps.state.set({
    ...current,
    accountId: request.accountId,
    revision: latest.revision,
    parts: revisionsOf(latest),
    known,
    syncedAt: now(),
    joined: strategy === 'join' || current.joined,
  })
  // Changes made while this sync ran are newer than its snapshot, so they wait for the next one.
  const stillPending: PendingChanges = {}
  for (const [part, keys] of Object.entries(deps.changes.refresh())) {
    const newer = Object.entries(keys).filter(([, at]) => at > snapshotAt)
    if (newer.length > 0) stillPending[part] = Object.fromEntries(newer)
  }
  deps.changes.set(stillPending)
  return { kind: 'synced', applied: applying }
}
