import { describe, expect, it } from 'vitest'
import { migratePlanSettings } from './persistence'

describe('migratePlanSettings', () => {
  it('gives settings saved before focus areas none', () => {
    expect(migratePlanSettings({ minutes: 60 }, 1)).toEqual({ minutes: 60, focus: [] })
  })

  it('discards data it cannot read', () => {
    expect(migratePlanSettings(null, 1)).toBeUndefined()
    expect(migratePlanSettings({ minutes: 60 }, 9)).toBeUndefined()
  })
})
