import { describe, expect, it } from 'vitest'
import { mergePart, type Kept, type MergeInput, type Version } from './merge'

/** A version whose fingerprint is its text, which is all the merge compares. */
const v = (value: string, savedAt = 100): Version => ({ hash: `#${value}`, savedAt, value })
const known = (value: string, savedAt = 100): Version => ({ hash: `#${value}`, savedAt })
const items = (entries: Record<string, Version>) => new Map(Object.entries(entries))

const merge = (input: Partial<MergeInput>) =>
  mergePart({ base: new Map(), local: new Map(), remote: new Map(), now: 1000, ...input })

const values = (merged: Map<string, Kept>) =>
  Object.fromEntries([...merged].map(([key, item]) => [key, item.value]))

describe('mergePart', () => {
  it('keeps what neither side changed, with nothing to write or upload', () => {
    const result = merge({
      base: items({ a: known('1') }),
      local: items({ a: v('1') }),
      remote: items({ a: known('1') }),
    })
    expect(values(result.merged)).toEqual({ a: '1' })
    expect(result.toApply.size).toBe(0)
    expect(result.changedRemote).toBe(false)
    expect(result.lost).toEqual([])
  })

  it('takes a change made only on this device, and uploads it', () => {
    const result = merge({
      base: items({ a: known('1') }),
      local: items({ a: v('2') }),
      remote: items({ a: known('1') }),
    })
    expect(values(result.merged)).toEqual({ a: '2' })
    expect(result.toApply.size).toBe(0)
    expect(result.changedRemote).toBe(true)
    expect(result.lost).toEqual([])
  })

  it('takes a change made only in the cloud, and writes it here', () => {
    const result = merge({
      base: items({ a: known('1') }),
      local: items({ a: v('1') }),
      remote: items({ a: v('2') }),
    })
    expect(values(result.merged)).toEqual({ a: '2' })
    expect([...result.toApply]).toEqual([['a', '2']])
    expect(result.changedRemote).toBe(false)
  })

  it('carries deletions both ways', () => {
    const base = items({ here: known('1'), there: known('2') })
    const result = merge({ base, local: items({ there: v('2') }), remote: items({ here: v('1') }) })
    expect(values(result.merged)).toEqual({})
    expect([...result.toApply]).toEqual([['there', null]])
    expect(result.changedRemote).toBe(true)
    expect(result.lost).toEqual([])
  })

  it('keeps records added on both devices', () => {
    const result = merge({ local: items({ g1: v('game 1') }), remote: items({ g2: v('game 2') }) })
    // With no common past, each side's own record is new to the other: neither is lost.
    expect(values(result.merged)).toEqual({ g1: 'game 1', g2: 'game 2' })
    expect([...result.toApply]).toEqual([['g2', 'game 2']])
    expect(result.changedRemote).toBe(true)
  })

  it('lets the later change win when both sides changed an item, keeping the other', () => {
    const base = items({ a: known('1') })
    const laterHere = merge({
      base,
      local: items({ a: v('here', 300) }),
      remote: items({ a: v('there', 200) }),
    })
    expect(values(laterHere.merged)).toEqual({ a: 'here' })
    expect(laterHere.lost).toEqual([{ key: 'a', side: 'remote', value: 'there' }])
    const laterThere = merge({
      base,
      local: items({ a: v('here', 200) }),
      remote: items({ a: v('there', 300) }),
    })
    expect(values(laterThere.merged)).toEqual({ a: 'there' })
    expect(laterThere.lost).toEqual([{ key: 'a', side: 'local', value: 'here' }])
    expect([...laterThere.toApply]).toEqual([['a', 'there']])
  })

  it('weighs a deletion against a change by when each side last saved', () => {
    const base = items({ a: known('1', 100) })
    const edited = merge({ base, local: new Map(), remote: items({ a: v('2', 500) }) })
    expect(values(edited.merged)).toEqual({ a: '2' })
    expect(edited.lost).toEqual([])
  })

  it('uses a store’s own merge when both sides changed an item', () => {
    const seen: (string | undefined)[] = []
    const result = merge({
      base: items({ cards: { ...known('{}'), value: '{}' } }),
      local: items({ cards: v('{"x":1}') }),
      remote: items({ cards: v('{"y":1}') }),
      resolve: (_key, { base, local, remote }) => {
        seen.push(base)
        return JSON.stringify({ ...JSON.parse(local), ...JSON.parse(remote) })
      },
    })
    expect(seen).toEqual(['{}'])
    expect(result.merged.get('cards')).toEqual({ value: '{"x":1,"y":1}', savedAt: 1000 })
    expect([...result.toApply]).toEqual([['cards', '{"x":1,"y":1}']])
    expect(result.changedRemote).toBe(true)
    expect(result.lost).toEqual([])
  })

  it('replaces one side with the other at the player’s choice, keeping what it replaced', () => {
    const local = items({ a: v('mine'), only: v('here') })
    const remote = items({ a: v('saved'), cloud: v('there') })
    const saved = merge({ local, remote, strategy: 'remote' })
    expect(values(saved.merged)).toEqual({ a: 'saved', cloud: 'there' })
    expect(Object.fromEntries(saved.toApply)).toEqual({ a: 'saved', only: null, cloud: 'there' })
    expect(saved.changedRemote).toBe(false)
    expect(saved.lost).toEqual([
      { key: 'a', side: 'local', value: 'mine' },
      { key: 'only', side: 'local', value: 'here' },
    ])
    const mine = merge({ local, remote, strategy: 'local' })
    expect(values(mine.merged)).toEqual({ a: 'mine', only: 'here' })
    expect(mine.toApply.size).toBe(0)
    expect(mine.changedRemote).toBe(true)
  })

  it('joins two pasts at a first sign-in, the account’s version standing where both differ', () => {
    // Saved here long after the account's: a new device's defaults are always newer.
    const local = items({ settings: v('defaults', 900), here: v('mine', 900) })
    const remote = items({ settings: v('chosen', 100), there: v('saved', 100) })
    const result = merge({ local, remote, strategy: 'join' })
    expect(values(result.merged)).toEqual({ settings: 'chosen', here: 'mine', there: 'saved' })
    expect(Object.fromEntries(result.toApply)).toEqual({ settings: 'chosen', there: 'saved' })
    expect(result.changedRemote).toBe(true)
    expect(result.lost).toEqual([{ key: 'settings', side: 'local', value: 'defaults' }])
  })

  it('converges: after both devices sync, a second sync changes nothing', () => {
    // Generated histories: random edits on two devices from a shared start, synced laptop first, then phone.
    let seed = 7
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let round = 0; round < 200; round += 1) {
      const keys = ['a', 'b', 'c', 'd']
      const start = new Map(keys.map((key) => [key, `${key}0`]))
      const edit = (device: string, time: number) => {
        const next = new Map(start)
        for (const key of keys) {
          const roll = random()
          if (roll < 0.25) next.set(key, `${key}-${device}`)
          else if (roll < 0.35) next.delete(key)
        }
        if (random() < 0.3) next.set(`new-${device}`, device)
        return new Map(
          [...next].map(([key, value]) => [key, v(value, start.get(key) === value ? 100 : time)]),
        )
      }
      const base = new Map([...start].map(([key, value]) => [key, known(value)]))
      const laptop = edit('laptop', 200 + round)
      const phone = edit('phone', 300 - round)
      const cloud = new Map([...start].map(([key, value]) => [key, v(value)]))

      const first = merge({ base, local: laptop, remote: cloud })
      const cloudAfterLaptop = new Map(
        [...first.merged].map(([key, item]) => [key, v(item.value, item.savedAt)]),
      )
      const second = merge({ base, local: phone, remote: cloudAfterLaptop })
      const phoneAfter = new Map([...second.merged].map(([key, item]) => [key, v(item.value, item.savedAt)]))

      const laptopAfter = merge({
        base: new Map([...first.merged].map(([key, item]) => [key, known(item.value, item.savedAt)])),
        local: new Map([...first.merged].map(([key, item]) => [key, v(item.value, item.savedAt)])),
        remote: phoneAfter,
      })
      expect(values(laptopAfter.merged)).toEqual(values(second.merged))
      expect(laptopAfter.changedRemote).toBe(false)
      // Nothing either device added is ever dropped.
      const added = [...laptop.keys(), ...phone.keys()].filter((key) => key.startsWith('new-'))
      expect(added.filter((key) => !second.merged.has(key))).toEqual([])
    }
  })
})
