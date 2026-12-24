import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { createRecordStore, memoryBackend, type RecordBackend } from './recordStore'
import { reportStorageApplied } from './storageEvents'

const schema = z.object({ id: z.string(), score: z.number() })
type Item = z.output<typeof schema>

const envelope = (v: number, data: unknown) => ({ v, data })

function setup(
  initial: [string, unknown][] = [],
  options: { migrate?: (data: unknown, from: number) => unknown } = {},
) {
  const backend = memoryBackend(initial)
  const store = createRecordStore({
    name: 'test',
    cloud: true,
    version: 2,
    schema,
    id: (item) => item.id,
    order: (a: Item, b: Item) => b.score - a.score,
    backend: () => backend,
    ...options,
  })
  return { store, backend }
}

describe('createRecordStore', () => {
  it('loads valid records in order and skips the rest', async () => {
    const { store } = setup([
      ['a', envelope(2, { id: 'a', score: 1 })],
      ['b', envelope(2, { id: 'b', score: 5 })],
      ['bad', envelope(2, { id: 'bad' })],
      ['future', envelope(3, { id: 'future', score: 9 })],
      ['junk', 'not an envelope'],
    ])
    expect(store.get()).toEqual({ status: 'loading', records: [] })
    await store.load()
    expect(store.get()).toEqual({
      status: 'ready',
      records: [
        { id: 'b', score: 5 },
        { id: 'a', score: 1 },
      ],
    })
  })

  it('migrates records written by an older version, or drops them', async () => {
    const { store } = setup(
      [
        ['old', envelope(1, { id: 'old', points: 7 })],
        ['gone', envelope(1, { id: 'gone', points: -1 })],
      ],
      {
        migrate: (data) => {
          const { id, points } = data as { id: string; points: number }
          return points < 0 ? undefined : { id, score: points }
        },
      },
    )
    await store.load()
    expect(store.get().records).toEqual([{ id: 'old', score: 7 }])
  })

  it('drops older records when there is no migration', async () => {
    const { store } = setup([['old', envelope(1, { id: 'old', score: 1 })]])
    await store.load()
    expect(store.get().records).toEqual([])
  })

  it('puts, updates and removes records, and persists them', async () => {
    const { store, backend } = setup()
    await store.load()
    const seen = vi.fn<() => void>()
    store.subscribe(seen)
    await store.put([
      { id: 'a', score: 1 },
      { id: 'b', score: 2 },
    ])
    await store.update('a', (item) => ({ ...item, score: 3 }))
    await store.update('missing', (item) => item)
    await store.remove('b')
    expect(store.find('a')).toEqual({ id: 'a', score: 3 })
    expect(store.get().records).toEqual([{ id: 'a', score: 3 }])
    expect(seen).toHaveBeenCalledTimes(3)
    expect(await backend.getAll()).toEqual([envelope(2, { id: 'a', score: 3 })])
  })

  it('keeps the snapshot stable between changes', async () => {
    const { store } = setup([['a', envelope(2, { id: 'a', score: 1 })]])
    await store.load()
    expect(store.get()).toBe(store.get())
  })

  it('loads on first subscription', async () => {
    const { store } = setup([['a', envelope(2, { id: 'a', score: 1 })]])
    store.subscribe(() => {})
    await vi.waitFor(() => expect(store.get().status).toBe('ready'))
  })

  it('reads again when something else changed the records while it was reading them', async () => {
    const { store, backend } = setup([['a', envelope(2, { id: 'a', score: 1 })]])
    const { getAll } = backend
    let release: (() => void) | undefined
    const held = new Promise<void>((resolve) => (release = resolve))
    backend.getAll = async () => {
      const read = await getAll()
      await held
      return read
    }
    const loaded = store.load()
    await backend.putMany([['a', envelope(2, { id: 'a', score: 2 })]])
    reportStorageApplied('test')
    release?.()
    await loaded
    expect(store.find('a')).toEqual({ id: 'a', score: 2 })
  })

  it('hears of another tab’s change while it is loading', async () => {
    const channel = Object.assign(new EventTarget(), { postMessage: () => {} })
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(function () {
        return channel
      }),
    )
    const { store, backend } = setup([['a', envelope(2, { id: 'a', score: 1 })]])
    vi.unstubAllGlobals()
    const { getAll } = backend
    const reads = vi.fn<() => Promise<unknown[]>>(async () => {
      const read = await getAll()
      if (reads.mock.calls.length === 1) {
        await backend.putMany([['a', envelope(2, { id: 'a', score: 2 })]])
        channel.dispatchEvent(new Event('message'))
      }
      return read
    })
    backend.getAll = reads
    await store.load()
    expect(store.find('a')).toEqual({ id: 'a', score: 2 })
  })

  it('loads what the cloud sync wrote around it', async () => {
    const { store, backend } = setup()
    await store.load()
    await backend.putMany([['a', envelope(2, { id: 'a', score: 1 })]])
    reportStorageApplied('test')
    await vi.waitFor(() => expect(store.find('a')).toEqual({ id: 'a', score: 1 }))
  })

  it('reports a backend that cannot be read', async () => {
    const failing: RecordBackend = {
      getAll: () => Promise.reject(new Error('blocked')),
      entries: () => Promise.reject(new Error('blocked')),
      putMany: async () => {},
      delete: async () => {},
    }
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = createRecordStore({
      name: 't',
      cloud: true,
      version: 1,
      schema,
      id: (item) => item.id,
      backend: () => failing,
    })
    await store.load()
    expect(store.get().status).toBe('error')
    expect(error).toHaveBeenCalled()
  })
})
