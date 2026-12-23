import { describe, expect, it } from 'vitest'
import type { AccountState } from './account'
import { NUDGE_PAUSE_MS, showSignInNudge, type NudgeInput } from './signInNudge'

const SIGNED_OUT: AccountState = { phase: 'signed-out', providers: ['google'] }
const NOW = 1_800_000_000_000

const input = (patch: Partial<NudgeInput> = {}): NudgeInput => ({
  account: SIGNED_OUT,
  hasProgress: true,
  dismissedAt: null,
  now: NOW,
  ...patch,
})

describe('showSignInNudge', () => {
  it('invites a signed-out player with progress, where accounts are offered', () => {
    expect(showSignInNudge(input())).toBe(true)
    expect(showSignInNudge(input({ hasProgress: false }))).toBe(false)
    expect(showSignInNudge(input({ account: { phase: 'signed-out', providers: [] } }))).toBe(false)
    expect(showSignInNudge(input({ account: { phase: 'unavailable' } }))).toBe(false)
    expect(showSignInNudge(input({ account: { phase: 'loading' } }))).toBe(false)
  })

  it('stays away for a month after "not now"', () => {
    expect(showSignInNudge(input({ dismissedAt: NOW - NUDGE_PAUSE_MS + 1 }))).toBe(false)
    expect(showSignInNudge(input({ dismissedAt: NOW - NUDGE_PAUSE_MS }))).toBe(true)
  })
})
