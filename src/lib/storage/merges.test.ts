import { describe, expect, it } from 'vitest'
import { seededRng } from '@/lib/random'
import { later, mergeLists, mergeRecords, newestEntries } from './merges'

const firstWins = <V>(local: V): V => local

describe('mergeRecords', () => {
  it('takes each side’s own changes, deletions included', () => {
    const base = { kept: 1, changedHere: 1, changedThere: 1, deletedHere: 1, deletedThere: 1 }
    const local = { kept: 1, changedHere: 2, changedThere: 1, deletedThere: 1, addedHere: 1 }
    const remote = { kept: 1, changedHere: 1, changedThere: 3, deletedHere: 1, addedThere: 1 }
    expect(mergeRecords({ base, local, remote }, firstWins)).toEqual({
      kept: 1,
      changedHere: 2,
      changedThere: 3,
      addedHere: 1,
      addedThere: 1,
    })
  })

  it('gives a key both sides changed to the store, with the common version', () => {
    const seen: unknown[] = []
    const merged = mergeRecords({ base: { a: 1 }, local: { a: 2 }, remote: { a: 3 } }, (l, r, b) => {
      seen.push([l, r, b])
      return l + r
    })
    expect(merged).toEqual({ a: 5 })
    expect(seen).toEqual([[2, 3, 1]])
  })

  it('keeps a key one side changed and the other deleted', () => {
    expect(mergeRecords({ base: { a: 1 }, local: { a: 2 }, remote: {} }, firstWins)).toEqual({ a: 2 })
    expect(mergeRecords({ base: { a: 1 }, local: {}, remote: { a: 3 } }, firstWins)).toEqual({ a: 3 })
  })

  it('keeps everything either side has when there is no common past', () => {
    expect(
      mergeRecords({ base: undefined, local: { a: 1, b: 1 }, remote: { b: 2, c: 1 } }, (l, r) =>
        Math.max(l, r),
      ),
    ).toEqual({ a: 1, b: 2, c: 1 })
  })

  it('compares values, not references', () => {
    const merged = mergeRecords(
      { base: { a: { n: 1 } }, local: { a: { n: 1 } }, remote: { a: { n: 2 } } },
      () => ({ n: 0 }),
    )
    expect(merged).toEqual({ a: { n: 2 } })
  })
})

describe('mergeLists', () => {
  it('keeps both sides’ additions and drops what either removed', () => {
    const merged = mergeLists(
      { base: ['a', 'b', 'c'], local: ['x', 'a', 'b'], remote: ['a', 'c', 'y'] },
      (id) => id,
    )
    expect(merged).toEqual(['x', 'a', 'y'])
  })

  it('converges on generated histories: every addition survives, every removal holds', () => {
    const rng = seededRng(7)
    for (let round = 0; round < 200; round += 1) {
      const base = Array.from({ length: Math.floor(rng() * 6) }, (_, i) => `b${i}`)
      const edit = (side: string) => {
        const kept = base.filter(() => rng() > 0.3)
        const added = Array.from({ length: Math.floor(rng() * 4) }, (_, i) => `${side}${round}-${i}`)
        return [...added, ...kept]
      }
      const local = edit('l')
      const remote = edit('r')
      const merged = new Set(mergeLists({ base, local, remote }, (id) => id))
      const there = (id: string) => local.includes(id) && remote.includes(id)
      for (const id of [...local, ...remote].filter((added) => !base.includes(added)))
        expect(merged.has(id)).toBe(true)
      for (const id of base) expect(merged.has(id)).toBe(there(id))
      expect(mergeLists({ base, local: remote, remote: local }, (id) => id).toSorted()).toEqual(
        [...merged].toSorted(),
      )
    }
  })
})

describe('helpers', () => {
  it('keeps the newest entries and prefers the later version', () => {
    expect(Object.keys(newestEntries({ a: { at: 3 }, b: { at: 1 }, c: { at: 2 } }, 2))).toEqual(['c', 'a'])
    expect(later({ at: 1, v: 'here' }, { at: 2, v: 'there' }).v).toBe('there')
    expect(later({ at: 2, v: 'here' }, { at: 2, v: 'there' }).v).toBe('here')
  })
})
