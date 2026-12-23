import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { CLOUD_COLLECTIONS, DEVICE_ONLY_KEYS, declaredStores, travels, type StoreDeclaration } from './cloud'

const SRC = join(import.meta.dirname, '..', '..')

/** Every module that makes a store, found by what it calls, so a new one cannot be left out by forgetting a list. */
function storeModules(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return storeModules(path)
    if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return []
    const source = readFileSync(path, 'utf8')
    return /\b(createPersistentStore|createRecordStore|conceptCardStore)\(/.test(source) ? [path] : []
  })
}

/** The names of every property anywhere in a schema: where a key or token would sit. */
function propertyNames(schema: z.ZodType): string[] {
  const names: string[] = []
  const walk = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(walk)
    else if (typeof node === 'object' && node !== null) {
      for (const [field, value] of Object.entries(node)) {
        if (field === 'properties' && typeof value === 'object' && value !== null)
          names.push(...Object.keys(value))
        walk(value)
      }
    }
  }
  walk(z.toJSONSchema(schema, { unrepresentable: 'any', io: 'input' }))
  return names
}

/** Property names that hold a credential. `keys` is the coach's pair of AI keys. */
const SECRET = /token|secret|password|verifier|api_?key|^keys?$/i

let stores: StoreDeclaration[] = []

beforeAll(async () => {
  await Promise.all(storeModules(SRC).map((path) => import(/* @vite-ignore */ path)))
  stores = declaredStores()
}, 60_000)

describe('the cloud save inventory', () => {
  it('finds the stores, every one of them declared', () => {
    const keys = new Set(stores.map((store) => store.key))
    const missing = [
      'preferences',
      'openings.memory',
      'coach.settings',
      'lichess.auth',
      'games',
      'own-puzzles',
    ].filter((known) => !keys.has(known))
    expect(missing).toEqual([])
    expect(stores.length).toBeGreaterThan(35)
  })

  it('lists exactly the profile entries that stay on the device', () => {
    const deviceOnly = stores
      .filter((store) => store.kind === 'value' && store.scope === 'profile' && !store.cloud)
      .map((store) => store.key)
    expect(new Set(deviceOnly)).toEqual(DEVICE_ONLY_KEYS)
    expect(travels('openings.memory')).toBe(true)
    expect(travels('coach.settings')).toBe(false)
  })

  it('lists exactly the record collections that travel', () => {
    const travelling = stores
      .filter((store) => store.kind === 'records' && store.cloud)
      .map((store) => store.key)
    expect(new Set(travelling)).toEqual(new Set(CLOUD_COLLECTIONS))
  })

  it('keeps what describes the device on the device', () => {
    expect(stores.filter((store) => store.scope === 'device' && store.cloud)).toEqual([])
  })

  it('never sends a key or a token', () => {
    const leaks = stores
      .filter((store) => store.cloud)
      .flatMap((store) =>
        propertyNames(store.schema)
          .filter((name) => SECRET.test(name))
          .map((name) => `${store.key}.${name}`),
      )
    expect(leaks).toEqual([])
  })

  it('recognises the secrets it keeps back, so the check above can see one', () => {
    const keptBack = ['coach.settings', 'lichess.auth', 'lichess.pendingLogin'].map((key) =>
      stores.find((store) => store.key === key),
    )
    expect(keptBack.map((store) => store?.cloud)).toEqual([false, false, false])
    const unseen = keptBack.filter(
      (store) => !store || !propertyNames(store.schema).some((name) => SECRET.test(name)),
    )
    expect(unseen).toEqual([])
  })
})
