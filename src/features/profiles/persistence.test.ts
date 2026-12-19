import { describe, expect, it } from 'vitest'
import { migrateProfiles } from './persistence'

describe('migrateProfiles', () => {
  it('gives profiles saved before levels an unknown level', () => {
    const v1 = {
      active: 'default',
      profiles: [{ id: 'default', name: 'Asha', color: 'blue', ratingGoal: 1500, createdAt: 1 }],
    }
    expect(migrateProfiles(v1, 1)).toEqual({
      active: 'default',
      profiles: [{ id: 'default', name: 'Asha', color: 'blue', ratingGoal: 1500, level: null, createdAt: 1 }],
    })
  })

  it('discards data from versions it does not know', () => {
    expect(migrateProfiles({ active: 'default', profiles: [] }, 7)).toBeUndefined()
  })
})
