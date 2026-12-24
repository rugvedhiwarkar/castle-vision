import { describe, expect, it } from 'vitest'
import { formatDuration, formatSeconds, formatWait } from './format'

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [999, '0:00'],
    [61_000, '1:01'],
    [3_599_000, '59:59'],
    [3_600_000, '1:00:00'],
    [37_230_000, '10:20:30'],
    [-5_000, '0:00'],
  ])('%i ms → %s', (ms, expected) => expect(formatDuration(ms)).toBe(expected))
})

describe('formatSeconds', () => {
  it('shows one decimal', () => expect(formatSeconds(4_249)).toBe('4.2s'))
})

describe('formatWait', () => {
  it.each([
    [-10_000, 'now'],
    [0, 'now'],
    [10_000, 'in less than a minute'],
    [60_000, 'in 1 minute'],
    [10 * 60_000, 'in 10 minutes'],
    [90 * 60_000, 'in 2 hours'],
    [26 * 3_600_000, 'in 1 day'],
    [5 * 86_400_000, 'in 5 days'],
  ])('formats %d ms as %s', (ms, text) => expect(formatWait(ms)).toBe(text))
})
