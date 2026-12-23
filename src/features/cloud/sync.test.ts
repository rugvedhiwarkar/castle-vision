import { describe, expect, it } from 'vitest'
import { STORAGE_NAMESPACE } from '@/lib/storage/names'
import { memoryBackend, type RecordBackend } from '@/lib/storage/recordStore'
import type { SaveApi, SaveMeta } from './api'
import { decodePart } from './format'
import { localSave, type OutsideEntry } from './local'
import type { Lost } from './merge'
import { createPendingChangesStore, createSyncStateStore, type KeptBackup } from './persistence'
import { storeMerge } from './storeMerges'
import { syncOnce, type Bases, type SyncDeps } from './sync'

const ASHA = 'a'.repeat(32)
const BEN = 'b'.repeat(32)

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    data,
    get length() {
      return data.size
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  }
}

/** The account server's save, in memory, with its revision rules. */
function pretendCloud(account = ASHA) {
  let revision = 0
  const parts = new Map<string, { revision: number; bytes: Uint8Array<ArrayBuffer> }>()
  let beforeWrite: (() => Promise<void>) | undefined
  const meta = (): SaveMeta => ({
    account,
    revision,
    parts: [...parts].map(([name, part]) => ({ name, revision: part.revision })),
    limit: 50 * 1024 * 1024,
  })
  const api: SaveApi = {
    meta: async () => meta(),
    readPart: async (part) => {
      const stored = parts.get(part)
      if (!stored) throw new Error(`no part ${part}`)
      return stored.bytes.slice().buffer
    },
    writePart: async (part, bytes, base) => {
      const hook = beforeWrite
      beforeWrite = undefined
      await hook?.()
      if (base !== revision) return null
      revision += 1
      parts.set(part, { revision, bytes })
      return meta()
    },
  }
  return {
    api,
    parts,
    /** Runs `action` just before the next write lands, as if another device saved at that moment. */
    interrupt: (action: () => Promise<void>) => void (beforeWrite = action),
    items: async (part: string) => {
      const stored = parts.get(part)
      return stored
        ? Object.fromEntries(
            [...(await decodePart(stored.bytes.slice().buffer))].map(([k, i]) => [k, i.value]),
          )
        : {}
    },
  }
}

/** A device with its own storage, synced with `cloud` as Asha. */
function pretendDevice(
  cloud: ReturnType<typeof pretendCloud>,
  clock: { now: number },
  outside?: Record<string, OutsideEntry>,
) {
  const storage = memoryStorage()
  let bases: Bases = {}
  const backends = new Map<string, RecordBackend>([
    ['games', memoryBackend()],
    ['own-puzzles', memoryBackend()],
  ])
  const backups: { lost: ReadonlyMap<string, readonly Lost[]>; reason: KeptBackup['reason'] }[] = []
  const deps: SyncDeps = {
    api: cloud.api,
    local: localSave({
      namespace: STORAGE_NAMESPACE,
      storage,
      records: (collection) => backends.get(collection) ?? memoryBackend(),
      ...(outside ? { outside } : {}),
    }),
    state: createSyncStateStore({ storage: () => storage }),
    changes: createPendingChangesStore({ storage: () => storage }),
    keepBackup: async (lost, reason) => {
      if ([...lost.values()].every((versions) => versions.length === 0)) return null
      backups.push({ lost, reason })
      return { key: `backup-${backups.length}`, at: clock.now, items: 1, reason }
    },
    merges: async () => storeMerge,
    bases: {
      read: async () => bases,
      write: async (kept) => void (bases = kept),
    },
    now: () => clock.now,
  }
  const entry = (key: string) => storage.getItem(`${STORAGE_NAMESPACE}:${key}`)
  return {
    deps,
    storage,
    backups,
    entry,
    /** A change as a store makes it: the stored text, and the time the sync is told of. */
    set(key: string, data: unknown) {
      storage.setItem(`${STORAGE_NAMESPACE}:${key}`, JSON.stringify({ v: 1, data }))
      deps.changes.set((changes) => ({ ...changes, entries: { ...changes.entries, [key]: clock.now } }))
    },
    /** A store's reset: the entry removed, and the change reported. */
    remove(key: string) {
      storage.removeItem(`${STORAGE_NAMESPACE}:${key}`)
      deps.changes.set((changes) => ({ ...changes, entries: { ...changes.entries, [key]: clock.now } }))
    },
    async addGame(id: string, data: unknown) {
      await backends.get('games')?.putMany([[id, { v: 1, data }]])
      deps.changes.set((changes) => ({ ...changes, games: { ...changes.games, [id]: clock.now } }))
    },
    games: async () =>
      Object.fromEntries(((await backends.get('games')?.entries()) ?? []).map(([k, v]) => [k, v])),
    sync: (options: { canApply?: boolean; strategy?: 'merge' | 'remote' | 'local'; account?: string } = {}) =>
      syncOnce(deps, {
        accountId: options.account ?? ASHA,
        canApply: () => options.canApply ?? true,
        ...(options.strategy ? { strategy: options.strategy } : {}),
      }),
  }
}

/** An entry kept outside the profile's storage, such as its details in the device's profile list. */
function outsideEntry(text: string) {
  const entry = { text, read: () => entry.text, write: (next: string) => void (entry.text = next) }
  return entry
}

const playResult = (played: number, lastPlayed: number) => ({ played, solved: played, clean: 0, lastPlayed })

const data = (text: string | null) => (text === null ? null : (JSON.parse(text) as { data: unknown }).data)

describe('syncOnce', () => {
  it('uploads a first device’s progress and brings it to a second', async () => {
    const clock = { now: 1000 }
    const cloud = pretendCloud()
    const laptop = pretendDevice(cloud, clock)
    laptop.set('openings.memory', { e4: 1 })
    laptop.set('coach.settings', { keys: { gemini: 'secret' } })
    await laptop.addGame('g1', { moves: 'e4' })
    expect(await laptop.sync({ strategy: 'local' })).toEqual({ kind: 'synced', applied: false })
    expect(Object.keys(await cloud.items('entries'))).toEqual(['openings.memory'])
    expect(Object.keys(await cloud.items('games'))).toEqual(['g1'])

    const phone = pretendDevice(cloud, clock)
    expect(await phone.sync({ strategy: 'remote' })).toEqual({ kind: 'synced', applied: true })
    expect(data(phone.entry('openings.memory'))).toEqual({ e4: 1 })
    expect(phone.entry('coach.settings')).toBeNull()
    expect(await phone.games()).toEqual({ g1: { v: 1, data: { moves: 'e4' } } })
  })

  it('keeps the work of two devices used apart, and both end with the same save', async () => {
    const clock = { now: 1000 }
    const cloud = pretendCloud()
    const laptop = pretendDevice(cloud, clock)
    const phone = pretendDevice(cloud, clock)
    laptop.set('preferences', { theme: 'dark' })
    await laptop.sync({ strategy: 'local' })
    await phone.sync({ strategy: 'remote' })

    clock.now = 2000
    laptop.set('openings.memory', { e4: 1 })
    await laptop.addGame('laptop-game', {})
    phone.set('tactics.storm.runs', [30])
    await phone.addGame('phone-game', {})
    expect((await laptop.sync()).kind).toBe('synced')
    expect(await phone.sync()).toEqual({ kind: 'synced', applied: true })
    expect(await laptop.sync()).toEqual({ kind: 'synced', applied: true })

    const views = await Promise.all(
      [laptop, phone].map(async (device) => ({
        memory: data(device.entry('openings.memory')),
        storm: data(device.entry('tactics.storm.runs')),
        games: Object.keys(await device.games()).toSorted(),
      })),
    )
    const expected = { memory: { e4: 1 }, storm: [30], games: ['laptop-game', 'phone-game'] }
    expect(views).toEqual([expected, expected])
    const revision = (await cloud.api.meta()).revision
    expect(await laptop.sync()).toEqual({ kind: 'synced', applied: false })
    expect((await cloud.api.meta()).revision).toBe(revision)
  })

  it('adds up what two devices played between syncs, through the store’s own merge', async () => {
    const clock = { now: 1000 }
    const cloud = pretendCloud()
    const laptop = pretendDevice(cloud, clock)
    const phone = pretendDevice(cloud, clock)
    laptop.set('endgames.results', { 'queen-mate': playResult(3, 1000) })
    await laptop.sync({ strategy: 'local' })
    await phone.sync({ strategy: 'remote' })

    clock.now = 2000
    laptop.set('endgames.results', { 'queen-mate': playResult(5, 2000) })
    phone.set('endgames.results', { 'queen-mate': playResult(4, 2001), 'rook-mate': playResult(1, 2001) })
    await laptop.sync()
    expect(await phone.sync()).toEqual({ kind: 'synced', applied: true })
    await laptop.sync()

    const expected = { 'queen-mate': playResult(6, 2001), 'rook-mate': playResult(1, 2001) }
    expect(data(laptop.entry('endgames.results'))).toEqual(expected)
    expect(data(phone.entry('endgames.results'))).toEqual(expected)
    expect(phone.backups).toEqual([])
  })

  it('carries a deletion to the other device', async () => {
    const clock = { now: 1000 }
    const cloud = pretendCloud()
    const laptop = pretendDevice(cloud, clock)
    const phone = pretendDevice(cloud, clock)
    laptop.set('play.current', { fen: 'start' })
    await laptop.sync({ strategy: 'local' })
    await phone.sync({ strategy: 'remote' })
    laptop.remove('play.current')
    await laptop.sync()
    await phone.sync()
    expect(phone.entry('play.current')).toBeNull()
  })

  it('lets the later of two changes to one thing win, and keeps the other as a backup', async () => {
    const clock = { now: 1000 }
    const cloud = pretendCloud()
    const laptop = pretendDevice(cloud, clock)
    const phone = pretendDevice(cloud, clock)
    laptop.set('preferences', { theme: 'light' })
    await laptop.sync({ strategy: 'local' })
    await phone.sync({ strategy: 'remote' })

    clock.now = 2000
    laptop.set('preferences', { theme: 'dark' })
    clock.now = 3000
    phone.set('preferences', { theme: 'wood' })
    await laptop.sync()
    await phone.sync()
    expect(data(phone.entry('preferences'))).toEqual({ theme: 'wood' })
    expect(phone.backups).toHaveLength(1)
    expect(phone.backups[0]?.lost.get('entries')).toEqual([
      { key: 'preferences', side: 'remote', value: JSON.stringify({ v: 1, data: { theme: 'dark' } }) },
    ])
    await laptop.sync()
    expect(data(laptop.entry('preferences'))).toEqual({ theme: 'wood' })
  })

  it('merges again when another device saves while it uploads', async () => {
    const clock = { now: 1000 }
    const cloud = pretendCloud()
    const laptop = pretendDevice(cloud, clock)
    const phone = pretendDevice(cloud, clock)
    await laptop.sync({ strategy: 'local' })
    await phone.sync({ strategy: 'remote' })
    laptop.set('openings.memory', { e4: 1 })
    phone.set('tactics.storm.runs', [30])
    cloud.interrupt(async () => void (await phone.sync()))
    expect((await laptop.sync()).kind).toBe('synced')
    expect(Object.keys(await cloud.items('entries')).toSorted()).toEqual([
      'openings.memory',
      'tactics.storm.runs',
    ])
  })

  it('waits for the player before taking the cloud’s changes into an open page', async () => {
    const clock = { now: 1000 }
    const cloud = pretendCloud()
    const laptop = pretendDevice(cloud, clock)
    const phone = pretendDevice(cloud, clock)
    laptop.set('preferences', { theme: 'dark' })
    await laptop.sync({ strategy: 'local' })
    await phone.sync({ strategy: 'remote' })
    laptop.set('openings.memory', { e4: 1 })
    await laptop.sync()

    phone.set('tactics.storm.runs', [30])
    const before = phone.deps.state.refresh()
    expect(await phone.sync({ canApply: false })).toEqual({ kind: 'needs-load' })
    expect(phone.entry('openings.memory')).toBeNull()
    expect(phone.deps.state.refresh()).toEqual(before)
    expect(Object.keys(await cloud.items('entries'))).not.toContain('tactics.storm.runs')
    expect(await phone.sync({ canApply: true })).toEqual({ kind: 'synced', applied: true })
    expect(data(phone.entry('openings.memory'))).toEqual({ e4: 1 })
  })

  it('forgets the changes it uploaded, and only those', async () => {
    const clock = { now: 1000 }
    const cloud = pretendCloud()
    const laptop = pretendDevice(cloud, clock)
    laptop.set('preferences', { theme: 'dark' })
    cloud.interrupt(async () => {
      clock.now = 2000
      laptop.set('openings.memory', { e4: 1 })
    })
    await laptop.sync({ strategy: 'local' })
    expect(laptop.deps.changes.refresh()).toEqual({ entries: { 'openings.memory': 2000 } })
  })

  it('carries an entry kept outside the profile’s storage, such as its details', async () => {
    const clock = { now: 1000 }
    const cloud = pretendCloud()
    const laptopName = outsideEntry('{"v":1,"data":"Asha"}')
    const phoneName = outsideEntry('{"v":1,"data":"Player"}')
    const laptop = pretendDevice(cloud, clock, { 'profile.details': laptopName })
    const phone = pretendDevice(cloud, clock, { 'profile.details': phoneName })
    await laptop.sync()
    clock.now = 2000
    expect(await phone.sync({ strategy: 'remote' })).toEqual({ kind: 'synced', applied: true })
    expect(phoneName.text).toBe(laptopName.text)
    expect(phone.entry('profile.details')).toBeNull()

    // Changed without a report, as a rename in the profile list is: the sync still notices.
    clock.now = 3000
    phoneName.text = '{"v":1,"data":"Asha R."}'
    await phone.sync()
    await laptop.sync()
    expect(laptopName.text).toBe('{"v":1,"data":"Asha R."}')
  })

  it('stops when the server is signed in as someone else', async () => {
    const laptop = pretendDevice(pretendCloud(BEN), { now: 1000 })
    expect(await laptop.sync()).toEqual({ kind: 'other-account' })
  })
})
