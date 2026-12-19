import { describe, expect, it } from 'vitest'
import { moveCaches, moveKeyValueData, RENAMED_CACHES, type EnumerableStorage } from './legacyData'

const storageOf = (entries: Record<string, string>): EnumerableStorage & { data: Map<string, string> } => {
  const data = new Map(Object.entries(entries))
  return {
    data,
    get length() {
      return data.size
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

describe('moveKeyValueData', () => {
  it('moves every entry to the new prefix and removes the old ones', () => {
    const storage = storageOf({ 'kingmaker:prefs': 'a', 'kingmaker:openings.memory': 'b', other: 'c' })
    expect(moveKeyValueData(storage)).toBe(2)
    expect(Object.fromEntries(storage.data)).toEqual({
      'castle-vision:prefs': 'a',
      'castle-vision:openings.memory': 'b',
      other: 'c',
    })
  })

  it('never overwrites data saved under the new name', () => {
    const storage = storageOf({ 'kingmaker:prefs': 'old', 'castle-vision:prefs': 'new' })
    moveKeyValueData(storage)
    expect(Object.fromEntries(storage.data)).toEqual({ 'castle-vision:prefs': 'new' })
  })

  it('does nothing when there is nothing to move', () => {
    const storage = storageOf({ 'castle-vision:prefs': 'x' })
    expect(moveKeyValueData(storage)).toBe(0)
    expect(storage.data.size).toBe(1)
  })
})

const urlOf = (request: Request | string) => (typeof request === 'string' ? request : request.url)

/** Just enough of Cache Storage, keyed by URL. */
function cacheStorageOf(initial: Record<string, Record<string, string>>) {
  const caches = new Map(
    Object.entries(initial).map(([name, entries]) => [name, new Map(Object.entries(entries))]),
  )
  const cacheFor = (name: string) => {
    const entries = caches.get(name) ?? new Map<string, string>()
    caches.set(name, entries)
    return {
      keys: async () => [...entries.keys()].map((url) => new Request(url)),
      match: async (request: Request | string) => {
        const body = entries.get(urlOf(request))
        return body === undefined ? undefined : new Response(body)
      },
      put: async (request: Request | string, response: Response) =>
        void entries.set(urlOf(request), await response.text()),
    }
  }
  const storage = {
    has: async (name: string) => caches.has(name),
    open: async (name: string) => cacheFor(name),
    delete: async (name: string) => caches.delete(name),
  }
  return { caches, storage: storage as unknown as CacheStorage }
}

describe('moveCaches', () => {
  it('copies renamed caches into their new names and deletes the old ones', async () => {
    const { caches, storage } = cacheStorageOf({
      'kingmaker-models': { 'http://x/maia.onnx': 'model' },
      'kingmaker-explorer-v1': { 'http://x/a': 'old a', 'http://x/b': 'b' },
      'castle-vision-explorer-v1': { 'http://x/a': 'new a' },
    })
    await moveCaches(storage)
    expect([...caches.keys()].toSorted()).toEqual(Object.values(RENAMED_CACHES).toSorted())
    expect(Object.fromEntries(caches.get('castle-vision-models') ?? [])).toEqual({
      'http://x/maia.onnx': 'model',
    })
    expect(Object.fromEntries(caches.get('castle-vision-explorer-v1') ?? [])).toEqual({
      'http://x/a': 'new a',
      'http://x/b': 'b',
    })
  })

  it('leaves caches alone when there is nothing to move', async () => {
    const { caches, storage } = cacheStorageOf({ 'castle-vision-models': { 'http://x/m': 'm' } })
    await moveCaches(storage)
    expect([...caches.keys()]).toEqual(['castle-vision-models'])
  })
})
