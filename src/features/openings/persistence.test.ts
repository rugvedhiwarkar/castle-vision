import { describe, expect, it } from 'vitest'
import { migrateSettings } from './persistence'

describe('migrateSettings', () => {
  it('switches the coach voice and auto-continue on when upgrading from version 1', () => {
    expect(migrateSettings({ newPerDay: 15 }, 1)).toEqual({
      newPerDay: 15,
      coachVoice: true,
      autoContinue: true,
    })
  })

  it('switches auto-continue on when upgrading from version 2, keeping the voice choice', () => {
    expect(migrateSettings({ newPerDay: 15, coachVoice: false }, 2)).toEqual({
      newPerDay: 15,
      coachVoice: false,
      autoContinue: true,
    })
  })

  it('discards data it does not recognise', () => {
    expect(migrateSettings({ newPerDay: 15 }, 7)).toBeUndefined()
    expect(migrateSettings(null, 1)).toBeUndefined()
  })
})
