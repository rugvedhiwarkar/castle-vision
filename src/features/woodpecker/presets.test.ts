import { describe, expect, it } from 'vitest'
import { DEFAULT_PRESET_ID, presetForRating } from './presets'

describe('presetForRating', () => {
  it('uses the default while the level is unknown', () => {
    expect(presetForRating(null).id).toBe(DEFAULT_PRESET_ID)
  })

  it('picks a set a little below the player', () => {
    expect(presetForRating(400).id).toBe('foundation')
    expect(presetForRating(1050).id).toBe('developing')
    expect(presetForRating(1499).id).toBe('developing')
    expect(presetForRating(1650).id).toBe('intermediate')
    expect(presetForRating(2000).id).toBe('advanced')
  })
})
