import { describe, expect, it } from 'vitest'
import {
  batchOf,
  NO_USAGE,
  weekOf,
  withBatch,
  withCount,
  withSharing,
  withSource,
  withStep,
  withVisit,
} from './model'

const DAY_MS = 24 * 60 * 60 * 1000
/** Sunday 20 December 2026, noon UTC. */
const NOW = Date.UTC(2026, 11, 20, 12)

describe('usage counts', () => {
  it('add up per day and event, and stop when the player turns them off', () => {
    let state = withCount(NO_USAGE, NOW, 'puzzle-solved', '')
    state = withCount(state, NOW, 'puzzle-solved', '', 2)
    state = withCount(state, NOW - DAY_MS, 'chapter-finished', 'vienna')
    expect(state.days).toEqual({
      '2026-12-20': { 'puzzle-solved|': 3 },
      '2026-12-19': { 'chapter-finished|vienna': 1 },
    })
    const off = withSharing(state, false)
    expect(off.days).toEqual({})
    expect(withCount(off, NOW, 'puzzle-solved', '')).toBe(off)
  })

  it('count a device once a week as returning, by the week it was first used', () => {
    expect(weekOf(NOW)).toBe('2026-12-14')
    expect(weekOf(Date.UTC(2026, 11, 14))).toBe('2026-12-14')
    const first = withVisit(NO_USAGE, NOW)
    expect(first).toMatchObject({ firstWeek: '2026-12-14', activeWeek: '2026-12-14' })
    expect(withVisit(first, NOW + 1000)).toBe(first)
    const nextWeek = withVisit(first, NOW + 2 * DAY_MS)
    expect(nextWeek.firstWeek).toBe('2026-12-14')
    expect(nextWeek.days['2026-12-22']).toEqual({ 'returning|2026-12-14': 1 })
    expect(first.days['2026-12-20']).toEqual({ 'returning|2026-12-14': 1, 'newcomer|2026-12-14:visited': 1 })
  })

  it('follow a new device’s first steps, each counted once under its first week', () => {
    let state = withVisit(NO_USAGE, NOW)
    state = withStep(state, NOW, 'past-welcome')
    expect(withStep(state, NOW, 'past-welcome')).toBe(state)
    state = withCount(state, NOW, 'chapter-started', 'vienna')
    expect(state.newcomer?.steps).toEqual(['visited', 'past-welcome'])
    state = withCount(state, NOW, 'puzzle-solved', '')
    state = withCount(state, NOW, 'puzzle-solved', '')
    state = withVisit(state, NOW + DAY_MS)
    state = withVisit(state, NOW + 3 * DAY_MS)
    state = withVisit(state, NOW + 13 * DAY_MS)
    state = withVisit(state, NOW + 14 * DAY_MS)
    expect(state.newcomer?.steps).toEqual(['visited', 'past-welcome', 'trained', 'next-day', 'next-week'])
    expect(state.days['2026-12-20']).toMatchObject({ 'puzzle-solved|': 2, 'newcomer|2026-12-14:trained': 1 })
    expect(state.days['2026-12-21']).toMatchObject({ 'newcomer|2026-12-14:next-day': 1 })
  })

  it('follow no device used before, nor one that does not share', () => {
    expect(withVisit(NO_USAGE, NOW, true).newcomer).toBeNull()
    const counted = { ...NO_USAGE, firstWeek: '2026-12-14', activeWeek: '2026-12-14' }
    expect(withVisit(counted, NOW)).toBe(counted)
    const off = withSharing(withVisit(NO_USAGE, NOW), false)
    expect(withStep(off, NOW, 'trained')).toBe(off)
  })

  it('remember and count the first link a new player came by, and only that', () => {
    const first = withSource(NO_USAGE, NOW, 'reddit')
    expect(first.source).toBe('reddit')
    expect(first.days['2026-12-20']).toEqual({ 'came-from|reddit': 1 })
    expect(withSource(first, NOW, 'youtube')).toBe(first)
    expect(withSource(NO_USAGE, NOW, null)).toBe(NO_USAGE)
    expect(withSource(NO_USAGE, NOW, 'reddit', true)).toBe(NO_USAGE)
    const off = withSharing(first, false)
    expect(off.source).toBeNull()
    expect(withSource(off, NOW, 'reddit')).toBe(off)
  })

  it('send the last week’s days, today included, and take back a batch that did not arrive', () => {
    let state = withCount(NO_USAGE, NOW, 'review-opened', '')
    state = withCount(state, NOW - DAY_MS, 'app-opened', 'tab-phone', 2)
    state = withCount(state, NOW - 9 * DAY_MS, 'puzzle-solved', '')
    const batch = batchOf(state, NOW)
    expect(batch).toEqual({
      days: [
        { day: '2026-12-19', counts: [{ event: 'app-opened', detail: 'tab-phone', count: 2 }] },
        { day: '2026-12-20', counts: [{ event: 'review-opened', detail: '', count: 1 }] },
      ],
    })
    expect(batchOf(NO_USAGE, NOW)).toBeNull()
    if (!batch) return
    const since = withCount(NO_USAGE, NOW, 'review-opened', '')
    expect(withBatch(since, batch).days).toEqual({
      '2026-12-19': { 'app-opened|tab-phone': 2 },
      '2026-12-20': { 'review-opened|': 2 },
    })
    expect(withBatch(withSharing(since, false), batch).days).toEqual({})
  })
})
