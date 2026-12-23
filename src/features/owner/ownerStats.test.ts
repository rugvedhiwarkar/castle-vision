import { describe, expect, it } from 'vitest'
import {
  arrivals,
  cohorts,
  courseProgress,
  dailyTotals,
  firstSteps,
  lastDays,
  period,
  playersByWeek,
  thisWeek,
  totalsBy,
  totalsByDetail,
  weekdayTotals,
  withShares,
  totalSince,
  weekOf,
  type UsageRow,
} from './ownerStats'

const row = (day: string, event: string, detail: string, count: number): UsageRow => ({
  day,
  event,
  detail,
  count,
})

/** Sunday 20 December 2026. */
const TODAY = '2026-12-20'

describe('the owner’s stats', () => {
  it('say which links brought visitors and accounts, and what came without one', () => {
    const rows = [
      row('2026-12-18', 'newcomer', '2026-12-14:visited', 10),
      row('2026-12-18', 'newcomer', '2026-12-14:trained', 6),
      row('2026-12-18', 'came-from', 'reddit', 4),
      row('2026-12-19', 'came-from', 'club-pune', 3),
      row('2026-12-19', 'account-created', 'google', 3),
      row('2026-12-19', 'account-from', 'club-pune', 2),
      row('2026-12-01', 'came-from', 'youtube', 9),
    ]
    expect(arrivals(rows, '2026-12-14')).toEqual([
      { source: 'club-pune', visitors: 3, accounts: 2 },
      { source: 'reddit', visitors: 4, accounts: 0 },
      { source: null, visitors: 3, accounts: 1 },
    ])
    expect(arrivals([], '2026-12-14')).toEqual([])
  })

  it('know the days and weeks', () => {
    expect(weekOf(TODAY)).toBe('2026-12-14')
    expect(weekOf('2026-12-14')).toBe('2026-12-14')
    expect(lastDays(TODAY, 3)).toEqual(['2026-12-18', '2026-12-19', '2026-12-20'])
  })

  it('add an event up per day and per detail', () => {
    const rows = [
      row('2026-12-19', 'app-opened', 'tab-phone', 3),
      row('2026-12-19', 'app-opened', 'app-computer', 2),
      row('2026-12-20', 'app-opened', 'tab-phone', 1),
      row('2026-12-10', 'app-opened', 'tab-phone', 9),
      row('2026-12-20', 'puzzle-solved', '', 7),
    ]
    expect(dailyTotals(rows, 'app-opened', lastDays(TODAY, 3))).toEqual([0, 5, 1])
    expect(totalsByDetail(rows, 'app-opened', '2026-12-14')).toEqual([
      { detail: 'tab-phone', count: 4 },
      { detail: 'app-computer', count: 2 },
    ])
    expect(totalSince(rows, 'app-opened', '2026-12-01')).toBe(15)
  })

  it('follow new devices’ first steps, saying nothing of a step some have not had time for', () => {
    const rows = [
      row('2026-12-15', 'newcomer', '2026-12-14:visited', 10),
      row('2026-12-15', 'newcomer', '2026-12-14:trained', 5),
      row('2026-12-08', 'newcomer', '2026-12-07:visited', 30),
      row('2026-12-09', 'newcomer', '2026-12-07:trained', 9),
      row('2026-12-09', 'newcomer', '2026-12-07:next-day', 3),
      row('2026-11-25', 'newcomer', '2026-11-23:visited', 10),
      row('2026-12-02', 'newcomer', '2026-11-23:next-week', 2),
    ]
    expect(firstSteps(rows, TODAY)).toEqual([
      { week: null, visited: 50, shares: [0, 14 / 50, 0, 3 / 40, 2 / 10] },
      { week: '2026-12-14', visited: 10, shares: [0, 0.5, 0, null, null] },
      { week: '2026-12-07', visited: 30, shares: [0, 0.3, 0, 0.1, null] },
      { week: '2026-11-23', visited: 10, shares: [0, 0, 0, 0, 0.2] },
    ])
    expect(firstSteps([], TODAY)).toEqual([])
  })

  it('count this week’s players, and the new ones among them', () => {
    const rows = [
      row('2026-12-15', 'returning', '2026-12-14', 4),
      row('2026-12-16', 'returning', '2026-11-30', 2),
      row('2026-12-08', 'returning', '2026-12-07', 5),
    ]
    expect(thisWeek(rows, TODAY)).toEqual({ players: 6, newPlayers: 4 })
  })

  it('follow each week’s newcomers a week, a month and three months on', () => {
    const rows = [
      // Ten newcomers in the week of 7 September; 6 back the next week, 3 four weeks on, 1 thirteen weeks on.
      row('2026-09-08', 'returning', '2026-09-07', 10),
      row('2026-09-15', 'returning', '2026-09-07', 6),
      row('2026-10-06', 'returning', '2026-09-07', 3),
      row('2026-12-08', 'returning', '2026-09-07', 1),
      // Four newcomers last week, two back this week, which is not over.
      row('2026-12-08', 'returning', '2026-12-07', 4),
      row('2026-12-15', 'returning', '2026-12-07', 2),
    ]
    const result = cohorts(rows, TODAY, 16)
    expect(result).toEqual([
      { week: '2026-12-07', size: 4, returned: [null, null, null] },
      { week: '2026-09-07', size: 10, returned: [0.6, 0.3, 0.1] },
    ])
  })

  it('compare a span with the one before it', () => {
    const rows = [
      row('2026-12-20', 'puzzle-solved', '', 6),
      row('2026-12-14', 'puzzle-solved', '', 3),
      // The seven days before: 7 to 13 December.
      row('2026-12-13', 'puzzle-solved', '', 2),
      row('2026-12-07', 'puzzle-solved', '', 2),
      row('2026-12-06', 'puzzle-solved', '', 50),
      row('2026-12-21', 'puzzle-solved', '', 50),
    ]
    expect(period(rows, 'puzzle-solved', TODAY, 7)).toEqual({ current: 9, previous: 4, change: 1.25 })
    expect(period(rows, 'app-opened', TODAY, 7)).toEqual({ current: 0, previous: 0, change: null })
  })

  it('group details and give their shares', () => {
    const rows = [
      row('2026-12-19', 'app-opened', 'tab-phone', 3),
      row('2026-12-19', 'app-opened', 'app-phone', 1),
      row('2026-12-20', 'app-opened', 'tab-computer', 4),
    ]
    const devices = totalsBy(rows, 'app-opened', '2026-12-14', (detail) => detail.split('-')[1] ?? '')
    expect(withShares(devices)).toEqual([
      { detail: 'computer', count: 4, share: 0.5 },
      { detail: 'phone', count: 4, share: 0.5 },
    ])
    expect(withShares([])).toEqual([])
  })

  it('count players per week, oldest first', () => {
    const rows = [
      row('2026-12-15', 'returning', '2026-12-14', 4),
      row('2026-12-16', 'returning', '2026-11-30', 2),
      row('2026-12-08', 'returning', '2026-12-07', 5),
      row('2026-10-01', 'returning', '2026-09-28', 9),
    ]
    expect(playersByWeek(rows, TODAY, 3)).toEqual([
      { week: '2026-11-30', players: 0, newcomers: 0 },
      { week: '2026-12-07', players: 5, newcomers: 5 },
      { week: '2026-12-14', players: 6, newcomers: 4 },
    ])
  })

  it('follow each course’s chapters and tests', () => {
    const rows = [
      row('2026-12-19', 'chapter-started', 'vienna', 2),
      row('2026-12-20', 'chapter-started', 'first-moves', 5),
      row('2026-12-20', 'chapter-finished', 'first-moves', 3),
      row('2026-12-20', 'test-finished', 'vienna', 1),
      row('2026-11-01', 'chapter-started', 'vienna', 40),
    ]
    expect(courseProgress(rows, '2026-12-14')).toEqual([
      { course: 'first-moves', started: 5, finished: 3, tests: 0 },
      { course: 'vienna', started: 2, finished: 0, tests: 1 },
    ])
  })

  it('add an event up per weekday, Monday first', () => {
    const rows = [
      row('2026-12-14', 'app-opened', 'tab-phone', 2),
      row('2026-12-20', 'app-opened', 'tab-phone', 3),
      row('2026-12-13', 'app-opened', 'tab-phone', 1),
    ]
    expect(weekdayTotals(rows, 'app-opened', '2026-12-01')).toEqual([2, 0, 0, 0, 0, 0, 4])
  })
})
