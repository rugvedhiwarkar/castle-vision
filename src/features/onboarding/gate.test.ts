import { describe, expect, it } from 'vitest'
import { decideWelcome, type ProfileActivity } from './gate'
import type { OnboardingState } from './persistence'

const NOTHING: ProfileActivity = {
  puzzles: 0,
  stormRuns: 0,
  woodpeckerSets: 0,
  openingCards: 0,
  playedGames: 0,
  importedGames: 0,
  coordinateRounds: 0,
}
const PENDING: OnboardingState = { status: 'pending', at: null, levelCardDismissed: false }

describe('decideWelcome', () => {
  it('sends a new profile with nothing done to the welcome', () => {
    expect(decideWelcome(PENDING, NOTHING, 5)).toEqual({ show: true, next: PENDING })
  })

  it('marks a profile with history as existing, once, without the welcome', () => {
    expect(decideWelcome(PENDING, { ...NOTHING, importedGames: 3 }, 5)).toEqual({
      show: false,
      next: { ...PENDING, status: 'existing', at: 5 },
    })
  })

  it.each(['finished', 'skipped', 'existing'] as const)('never shows it again once %s', (status) => {
    expect(decideWelcome({ ...PENDING, status, at: 1 }, NOTHING, 5).show).toBe(false)
  })
})
