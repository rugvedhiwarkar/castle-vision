import { describe, expect, it, vi } from 'vitest'
import type { BlobStore } from './blobStore'
import type { RecordCollection } from './names'
import {
  BackupError,
  collectBackup,
  deleteProfileData,
  fromBase64,
  parseBackup,
  profileKeys,
  restoreBackup,
  toBase64,
  type ProfileStorage,
} from './profileData'
import { memoryBackend, type RecordBackend } from './recordStore'

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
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

function memoryBlobs(): BlobStore & { data: Map<string, Blob> } {
  const data = new Map<string, Blob>()
  return {
    data,
    get: async (key) => data.get(key) ?? null,
    put: async (key, blob) => void data.set(key, blob),
    delete: async (key) => void data.delete(key),
    entries: async () => [...data.entries()],
  }
}

function profileStorage(initial: Record<string, string> = {}) {
  const storage = memoryStorage(initial)
  const backends = new Map<RecordCollection, RecordBackend>()
  const blobs = memoryBlobs()
  const deleteDatabase = vi.fn<(name: string) => Promise<void>>(async () => {})
  const deps: ProfileStorage = {
    storage,
    records: (collection) => {
      const existing = backends.get(collection)
      if (existing) return existing
      const backend = memoryBackend()
      backends.set(collection, backend)
      return backend
    },
    blobs,
    deleteDatabase,
  }
  return { deps, storage, blobs, deleteDatabase }
}

const PROFILE = { name: 'Asha', color: 'green', ratingGoal: 1500 }

describe('profileKeys and deleteProfileData', () => {
  it('finds and deletes only the given profile’s data', async () => {
    const { deps, storage, deleteDatabase } = profileStorage({
      'castle-vision:preferences': 'a',
      'castle-vision.profiles': 'list',
      'castle-vision@p1:preferences': 'b',
    })
    expect(profileKeys(storage, 'castle-vision')).toEqual(['preferences'])
    await deleteProfileData('castle-vision@p1', deps)
    expect([...storage.data.keys()]).toEqual(['castle-vision:preferences', 'castle-vision.profiles'])
    expect(deleteDatabase.mock.calls.map(([name]) => name)).toEqual([
      'castle-vision@p1-games',
      'castle-vision@p1-own-puzzles',
      'castle-vision@p1',
    ])
  })
})

describe('backups', () => {
  it('round-trips a profile into another namespace', async () => {
    const source = profileStorage({
      'castle-vision:preferences': '{"v":1,"data":{}}',
      'castle-vision:play.history': '{"v":1,"data":[]}',
      'castle-vision.profiles': 'not part of a profile',
    })
    await source.deps.records('games').putMany([['g1', { v: 1, data: { id: 'g1' } }]])
    await source.blobs.put('background', new Blob([new Uint8Array([1, 2, 250])], { type: 'image/png' }))

    const backup = await collectBackup('castle-vision', source.deps, PROFILE, 42)
    expect(backup).toMatchObject({
      format: 'castle-vision-backup',
      version: 1,
      exportedAt: 42,
      profile: PROFILE,
      keyValues: { preferences: '{"v":1,"data":{}}', 'play.history': '{"v":1,"data":[]}' },
      records: { games: [['g1', { v: 1, data: { id: 'g1' } }]], 'own-puzzles': [] },
      blobs: [{ key: 'background', type: 'image/png', base64: 'AQL6' }],
    })

    const target = profileStorage()
    await restoreBackup(parseBackup(JSON.stringify(backup)), 'castle-vision@p2', target.deps)
    expect(Object.fromEntries(target.storage.data)).toEqual({
      'castle-vision@p2:preferences': '{"v":1,"data":{}}',
      'castle-vision@p2:play.history': '{"v":1,"data":[]}',
    })
    expect(await target.deps.records('games').entries()).toEqual([['g1', { v: 1, data: { id: 'g1' } }]])
    const blob = target.blobs.data.get('background')
    expect(blob?.type).toBe('image/png')
    expect([...new Uint8Array((await blob?.arrayBuffer()) ?? new ArrayBuffer(0))]).toEqual([1, 2, 250])
  })

  it('leaves out the cloud sync’s link to an account, in new backups and when restoring old ones', async () => {
    const source = profileStorage({
      'castle-vision:preferences': '{"v":1,"data":{}}',
      'castle-vision:cloud.sync': '{"v":1,"data":{}}',
      'castle-vision:cloud.changes': '{"v":1,"data":{}}',
    })
    await source.blobs.put('cloud-bases', new Blob(['{}']))
    await source.blobs.put('cloud-backup:1', new Blob(['{}']))
    const backup = await collectBackup('castle-vision', source.deps, PROFILE, 42)
    expect(backup.keyValues).toEqual({ preferences: '{"v":1,"data":{}}' })
    expect(backup.blobs).toEqual([])

    const old = {
      ...backup,
      keyValues: { ...backup.keyValues, 'cloud.sync': '{"v":1,"data":{}}' },
      blobs: [{ key: 'cloud-bases', type: '', base64: '' }],
    }
    const target = profileStorage()
    await restoreBackup(old, 'castle-vision@p2', target.deps)
    expect([...target.storage.data.keys()]).toEqual(['castle-vision@p2:preferences'])
    expect(target.blobs.data.size).toBe(0)
  })

  it('leaves out AI keys and the Lichess token, in new backups and when restoring old ones', async () => {
    const secrets = {
      'coach.settings': 'ai-key',
      'lichess.auth': 'token',
      'lichess.pendingLogin': 'verifier',
    }
    const source = profileStorage({
      'castle-vision:preferences': '{"v":1,"data":{}}',
      ...Object.fromEntries(Object.entries(secrets).map(([key, value]) => [`castle-vision:${key}`, value])),
    })
    const backup = await collectBackup('castle-vision', source.deps, PROFILE, 42)
    expect(backup.keyValues).toEqual({ preferences: '{"v":1,"data":{}}' })
    const target = profileStorage()
    const old = { ...backup, keyValues: { ...backup.keyValues, ...secrets } }
    await restoreBackup(old, 'castle-vision@p2', target.deps)
    expect([...target.storage.data.keys()]).toEqual(['castle-vision@p2:preferences'])
  })

  it('explains files that are not backups', () => {
    expect(() => parseBackup('not json')).toThrow(new BackupError('This file is not a Castle Vision backup.'))
    expect(() => parseBackup('{"format":"something-else"}')).toThrow('not a Castle Vision backup')
    expect(() => parseBackup('{"format":"castle-vision-backup","version":2}')).toThrow('newer version')
  })

  it('encodes bytes as base64 and back', () => {
    const bytes = new Uint8Array(70_000).map((_, i) => i % 256)
    expect(fromBase64(toBase64(bytes))).toEqual(bytes)
  })
})
