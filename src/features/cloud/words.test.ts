import { describe, expect, it } from 'vitest'
import { statusWords, timeAgo } from './words'

const NOW = 1_800_000_000_000
const MINUTE = 60_000

describe('timeAgo', () => {
  it('reads like speech', () => {
    expect(timeAgo(NOW - 10_000, NOW)).toBe('just now')
    expect(timeAgo(NOW - MINUTE, NOW)).toBe('a minute ago')
    expect(timeAgo(NOW - 5 * MINUTE, NOW)).toBe('5 minutes ago')
    expect(timeAgo(NOW - 60 * MINUTE, NOW)).toBe('an hour ago')
    expect(timeAgo(NOW - 3 * 60 * MINUTE, NOW)).toBe('3 hours ago')
    expect(timeAgo(NOW - 24 * 60 * MINUTE, NOW)).toBe('yesterday')
    expect(timeAgo(NOW - 3 * 24 * 60 * MINUTE, NOW)).toBe('3 days ago')
    // A clock set back on another device is never "in" the future.
    expect(timeAgo(NOW + MINUTE, NOW)).toBe('just now')
  })
})

describe('statusWords', () => {
  it('says when progress was last saved, and what went wrong', () => {
    expect(statusWords({ phase: 'ready', syncedAt: NOW - 5 * MINUTE, problem: null }, NOW)).toEqual({
      line: 'Saved to your account 5 minutes ago.',
      problem: null,
    })
    expect(statusWords({ phase: 'ready', syncedAt: null, problem: 'offline' }, NOW)?.problem).toMatch(
      /safe here/,
    )
    expect(statusWords({ phase: 'working', syncedAt: null }, NOW)?.line).toBe('Saving to your account…')
  })

  it('leaves the choices and the off state to the card', () => {
    expect(statusWords({ phase: 'off' }, NOW)).toBeNull()
    expect(statusWords({ phase: 'choose' }, NOW)).toBeNull()
  })
})
