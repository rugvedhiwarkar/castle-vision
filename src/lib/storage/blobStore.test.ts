import { describe, expect, it } from 'vitest'
import { openBlobDatabase } from './blobStore'

interface FakeDatabase {
  version: number
  stores: Set<string>
  closed: boolean
}

/** Just enough of IndexedDB's open/upgrade behaviour, with databases that outlive connections. */
function fakeFactory(initial?: { version: number; stores: string[] }) {
  let saved = initial ? { version: initial.version, stores: new Set(initial.stores) } : null
  const opens: (number | undefined)[] = []

  const open = (_name: string, version?: number) => {
    opens.push(version)
    const listeners = new Map<string, () => void>()
    const current = saved ?? { version: 0, stores: new Set<string>() }
    const target = version ?? Math.max(current.version, 1)
    const db: FakeDatabase & { objectStoreNames: { contains(name: string): boolean } } = {
      version: target,
      stores: current.stores,
      closed: false,
      objectStoreNames: { contains: (name) => current.stores.has(name) },
    }
    const connection = Object.assign(db, {
      createObjectStore: (name: string) => current.stores.add(name),
      close: () => {
        db.closed = true
      },
    })
    const request = {
      result: connection,
      addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
    }
    queueMicrotask(() => {
      if (target > current.version) listeners.get('upgradeneeded')?.()
      saved = { version: target, stores: current.stores }
      listeners.get('success')?.()
    })
    return request
  }

  return { factory: { open } as unknown as IDBFactory, opens, saved: () => saved }
}

describe('openBlobDatabase', () => {
  it('creates the store in a new database', async () => {
    const { factory, saved } = fakeFactory()
    const db = await openBlobDatabase(factory, 'castle-vision')
    expect(db.objectStoreNames.contains('blobs')).toBe(true)
    expect(saved()?.version).toBe(1)
  })

  it('leaves a healthy database at its version', async () => {
    const { factory, opens } = fakeFactory({ version: 1, stores: ['blobs'] })
    await openBlobDatabase(factory, 'castle-vision')
    expect(opens).toEqual([undefined])
  })

  it('repairs a database that exists without the store', async () => {
    const { factory, opens, saved } = fakeFactory({ version: 1, stores: [] })
    const db = await openBlobDatabase(factory, 'castle-vision')
    expect(opens).toEqual([undefined, 2])
    expect(db.objectStoreNames.contains('blobs')).toBe(true)
    expect(saved()?.version).toBe(2)
  })
})
