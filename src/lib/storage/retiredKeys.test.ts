import { describe, expect, it } from 'vitest'
import type { EnumerableStorage } from './legacyData'
import { removeRetiredKeys } from './retiredKeys'

function memoryStorage(entries: Record<string, string>): EnumerableStorage & { data: Map<string, string> } {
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

describe('removeRetiredKeys', () => {
  it('removes retired entries from every profile and keeps everything else', () => {
    const storage = memoryStorage({
      'castle-vision:ui.sidebar.collapsed': '{"v":1,"data":true}',
      'castle-vision@p2:ui.sidebar.foldedGroups': '{"v":1,"data":["start"]}',
      'castle-vision:preferences': '{}',
      'castle-vision.profiles': '{}',
      'other-app:ui.sidebar.collapsed': 'kept',
    })
    expect(removeRetiredKeys(storage)).toBe(2)
    expect([...storage.data.keys()]).toEqual([
      'castle-vision:preferences',
      'castle-vision.profiles',
      'other-app:ui.sidebar.collapsed',
    ])
  })

  it('does nothing when there is nothing to remove', () => {
    const storage = memoryStorage({ 'castle-vision:preferences': '{}' })
    expect(removeRetiredKeys(storage)).toBe(0)
    expect(storage.data.size).toBe(1)
  })
})
