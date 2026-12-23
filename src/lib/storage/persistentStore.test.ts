import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { createPersistentStore, type KeyValueStorage } from './persistentStore'

function memoryStorage(
  initial: Record<string, string> = {},
): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

const schema = z.object({ count: z.number().int() })
const FALLBACK = { count: 0 }

const makeStore = (
  storage: KeyValueStorage,
  extra: { migrate?: (data: unknown, from: number) => unknown } = {},
) =>
  createPersistentStore({
    key: 'test',
    cloud: true,
    version: 2,
    schema,
    fallback: FALLBACK,
    storage: () => storage,
    ...extra,
  })

describe('createPersistentStore', () => {
  it('returns the fallback when nothing is stored', () => {
    expect(makeStore(memoryStorage()).get()).toBe(FALLBACK)
  })

  it('round-trips values through a namespaced, versioned envelope', () => {
    const storage = memoryStorage()
    makeStore(storage).set({ count: 3 })
    expect(JSON.parse(storage.data.get('castle-vision:test') ?? '')).toEqual({ v: 2, data: { count: 3 } })
    expect(makeStore(storage).get()).toEqual({ count: 3 })
  })

  it('applies functional updates against the current value', () => {
    const store = makeStore(memoryStorage())
    store.set({ count: 1 })
    store.set((previous) => ({ count: previous.count + 1 }))
    expect(store.get()).toEqual({ count: 2 })
  })

  it('returns a referentially stable snapshot between changes', () => {
    const store = makeStore(memoryStorage({ 'castle-vision:test': '{"v":2,"data":{"count":5}}' }))
    expect(store.get()).toBe(store.get())
  })

  it.each([
    ['corrupt JSON', '{not json'],
    ['a missing envelope', '{"count":1}'],
    ['a schema violation', '{"v":2,"data":{"count":"five"}}'],
    ['an unknown version without a migration', '{"v":1,"data":{"count":1}}'],
  ])('falls back on %s', (_, raw) => {
    expect(makeStore(memoryStorage({ 'castle-vision:test': raw })).get()).toBe(FALLBACK)
  })

  it('migrates data from older versions', () => {
    const storage = memoryStorage({ 'castle-vision:test': '{"v":1,"data":{"total":9}}' })
    const migrate = vi.fn<(data: unknown, from: number) => unknown>((data) => ({
      count: (data as { total: number }).total,
    }))
    expect(makeStore(storage, { migrate }).get()).toEqual({ count: 9 })
    expect(migrate).toHaveBeenCalledWith({ total: 9 }, 1)
  })

  it('notifies subscribers on change and stops after unsubscribe', () => {
    const store = makeStore(memoryStorage())
    const listener = vi.fn<() => void>()
    const unsubscribe = store.subscribe(listener)
    store.set({ count: 1 })
    store.set((previous) => previous) // no-op: unchanged reference
    unsubscribe()
    store.set({ count: 2 })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('resets to the fallback and removes the stored value', () => {
    const storage = memoryStorage()
    const store = makeStore(storage)
    store.set({ count: 4 })
    store.reset()
    expect(store.get()).toBe(FALLBACK)
    expect(storage.data.has('castle-vision:test')).toBe(false)
  })

  it('keeps working in memory when storage throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const failing: KeyValueStorage = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => {
        throw new Error('denied')
      },
    }
    const store = makeStore(failing)
    expect(store.get()).toBe(FALLBACK)
    store.set({ count: 7 })
    expect(store.get()).toEqual({ count: 7 })
    expect(console.error).toHaveBeenCalledOnce()
  })

  it('treats unavailable storage as empty', () => {
    const store = createPersistentStore({
      key: 'x',
      cloud: true,
      version: 1,
      schema,
      fallback: FALLBACK,
      storage: () => undefined,
    })
    store.set({ count: 1 })
    expect(store.get()).toEqual({ count: 1 })
  })
})
