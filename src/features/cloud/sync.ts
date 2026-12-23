import type { PersistentStore } from '@/lib/storage/persistentStore'
import type { SaveApi, SaveMeta } from './api'
import { decodePart, encodePart, fingerprint } from './format'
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

export async function syncOnce(deps: SyncDeps, request: SyncRequest): Promise<SyncOutcome> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    // oxlint-disable-next-line no-await-in-loop -- each attempt starts from the save the last one was refused by
    const outcome = await attemptSync(deps, request)
    if (outcome !== 'stale') return outcome
  }
  return { kind: 'busy' }
}

async function attemptSync(deps: SyncDeps, request: SyncRequest): Promise<SyncOutcome | 'stale'> {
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
  const bases = linked && deps.bases ? await deps.bases.read() : {}

  const results = new Map<string, MergeResult>()
  await Promise.all(
    CLOUD_PARTS.map(async (part) => {
      const base = linked
        ? await withTexts(knownVersions(state.known[part]), bases[part])
        : new Map<string, Version>()
      const remoteRevision = remoteRevisions.get(part)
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
  if (applying) await local.apply(toApply)

  let latest: SaveMeta = meta
  for (const [part, result] of results) {
    if (!result.changedRemote) continue
    // oxlint-disable-next-line no-await-in-loop -- each write names the revision the one before it made
    const written = await api.writePart(part, await encodePart(result.merged), latest.revision)
    if (!written) return 'stale'
    latest = written
  }

  if (deps.bases) {
    const kept: Bases = {}
    for (const [part, result] of results) {
      const texts = [...result.merged].filter(([key]) => mergeOf(part, key) !== undefined)
      if (texts.length > 0) kept[part] = Object.fromEntries(texts.map(([key, item]) => [key, item.value]))
    }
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
  deps.state.set({
    ...deps.state.refresh(),
    accountId: request.accountId,
    revision: latest.revision,
    parts: Object.fromEntries(latest.parts.map((part) => [part.name, part.revision])),
    known,
    syncedAt: now(),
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
