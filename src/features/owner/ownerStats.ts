import { z } from 'zod'

/**
 * The owner's Stats page (docs/plans/accounts-and-cloud-save.md, Part 3): what `/api/owner/stats` answers, and the
 * figures the page draws from it. Pure, so every figure is tested.
 */

const usageRowSchema = z.object({
  day: z.string(),
  event: z.string(),
  detail: z.string(),
  count: z.number(),
})

export type UsageRow = z.output<typeof usageRowSchema>

export const ownerStatsSchema = z.object({
  today: z.string(),
  usage: z.array(usageRowSchema),
  accounts: z.object({
    accounts: z.number(),
    newThisWeek: z.number(),
    signedInThisWeek: z.number(),
    byMethod: z.record(z.string(), z.number()),
    saves: z.number(),
    savesThisWeek: z.number(),
  }),
})

export type OwnerStats = z.output<typeof ownerStatsSchema>

const DAY_MS = 24 * 60 * 60 * 1000
const time = (day: string): number => Date.parse(`${day}T00:00:00Z`)
const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10)

/** `day` moved by `days`. */
export const shiftDay = (day: string, days: number): string => dayOf(time(day) + days * DAY_MS)

/** The Monday of `day`'s week. */
export const weekOf = (day: string): string => shiftDay(day, -((new Date(time(day)).getUTCDay() + 6) % 7))

/** The days from `days - 1` days before `today` to `today`, oldest first. */
export const lastDays = (today: string, days: number): string[] =>
  Array.from({ length: days }, (_, index) => shiftDay(today, index - days + 1))

const sum = (rows: readonly UsageRow[]): number => rows.reduce((total, row) => total + row.count, 0)

/** An event's total per day, over the days given. */
export function dailyTotals(rows: readonly UsageRow[], event: string, days: readonly string[]): number[] {
  const totals = new Map<string, number>()
  for (const row of rows) if (row.event === event) totals.set(row.day, (totals.get(row.day) ?? 0) + row.count)
  return days.map((day) => totals.get(day) ?? 0)
}

export interface DetailTotal {
  detail: string
  count: number
}

/**
 * An event's total since `since` (inclusive), grouped by what `group` makes of each detail, largest first. Grouping
 * splits a detail with two parts, such as `tab-phone`, into the place and the device.
 */
export function totalsBy(
  rows: readonly UsageRow[],
  event: string,
  since: string,
  group: (detail: string) => string,
): DetailTotal[] {
  const totals = new Map<string, number>()
  for (const row of rows)
    if (row.event === event && row.day >= since) {
      const key = group(row.detail)
      totals.set(key, (totals.get(key) ?? 0) + row.count)
    }
  return [...totals]
    .map(([detail, count]) => ({ detail, count }))
    .toSorted((a, b) => b.count - a.count || a.detail.localeCompare(b.detail))
}

/** An event's total since `since` (inclusive), by detail, largest first. */
export const totalsByDetail = (rows: readonly UsageRow[], event: string, since: string): DetailTotal[] =>
  totalsBy(rows, event, since, (detail) => detail)

/** Each total with its share of them all. */
export function withShares(totals: readonly DetailTotal[]): (DetailTotal & { share: number })[] {
  const all = totals.reduce((total, { count }) => total + count, 0)
  return totals.map((total) => ({ ...total, share: all === 0 ? 0 : total.count / all }))
}

/** An event's total since `since`, every detail together. */
export const totalSince = (rows: readonly UsageRow[], event: string, since: string): number =>
  sum(rows.filter((row) => row.event === event && row.day >= since))

export interface WeekNumbers {
  /** Devices used this week: each counts itself once a week. */
  players: number
  /** Of those, devices used for the first time this week. */
  newPlayers: number
}

export function thisWeek(rows: readonly UsageRow[], today: string): WeekNumbers {
  const week = weekOf(today)
  const returning = rows.filter((row) => row.event === 'returning' && weekOf(row.day) === week)
  return { players: sum(returning), newPlayers: sum(returning.filter((row) => row.detail === week)) }
}

/** How long after their first week players are asked about: a week, a month, three months. */
export const RETURN_WEEKS = [1, 4, 13] as const

export interface Cohort {
  /** The Monday of the week its players first used Castle Vision. */
  week: string
  size: number
  /** By {@link RETURN_WEEKS}: the share that came back that week, or null for a week not over yet. */
  returned: (number | null)[]
}

/** Each recent week's newcomers, and what share of them were back a week, a month and three months later. */
export function cohorts(rows: readonly UsageRow[], today: string, weeks = 12): Cohort[] {
  const current = weekOf(today)
  const active = new Map<string, number>()
  for (const row of rows) {
    if (row.event !== 'returning') continue
    const key = `${row.detail}|${weekOf(row.day)}`
    active.set(key, (active.get(key) ?? 0) + row.count)
  }
  return Array.from({ length: weeks }, (_, index) => shiftDay(current, -7 * index))
    .map((week) => {
      const size = active.get(`${week}|${week}`) ?? 0
      const returned = RETURN_WEEKS.map((after) => {
        const later = shiftDay(week, 7 * after)
        // A week counts once it is over.
        if (later >= current || size === 0) return null
        return (active.get(`${week}|${later}`) ?? 0) / size
      })
      return { week, size, returned }
    })
    .filter((cohort) => cohort.size > 0)
}

/**
 * A new device's first steps (docs/plans/sign-in-wall.md), and how many days after its cohort's Monday the last device
 * in it could still take each: a share is shown only once everyone has had the time.
 */
const FIRST_STEPS = [
  { step: 'past-welcome', settledAfter: 0 },
  { step: 'trained', settledAfter: 0 },
  { step: 'pressed-sign-in', settledAfter: 0 },
  { step: 'next-day', settledAfter: 7 },
  { step: 'next-week', settledAfter: 19 },
] as const

export interface FirstSteps {
  /** The Monday of the week these devices first came, or null for all the weeks together. */
  week: string | null
  visited: number
  /** The share of them that took each step, in the order of the page's columns; null while it is too early to say. */
  shares: (number | null)[]
}

/** How far each recent week's new devices got, newest first, after a row for all of them; empty without any. */
export function firstSteps(rows: readonly UsageRow[], today: string, weeks = 12): FirstSteps[] {
  const taken = new Map<string, number>()
  for (const row of rows)
    if (row.event === 'newcomer') taken.set(row.detail, (taken.get(row.detail) ?? 0) + row.count)
  const current = weekOf(today)
  const cohortWeeks = Array.from({ length: weeks }, (_, index) => shiftDay(current, -7 * index)).filter(
    (week) => (taken.get(`${week}:visited`) ?? 0) > 0,
  )
  if (cohortWeeks.length === 0) return []
  const shareOf = (among: readonly string[], { step, settledAfter }: (typeof FIRST_STEPS)[number]) => {
    const settled = among.filter((week) => settledAfter === 0 || today > shiftDay(week, settledAfter))
    const total = (name: string) =>
      settled.reduce((all, week) => all + (taken.get(`${week}:${name}`) ?? 0), 0)
    return settled.length === 0 ? null : total(step) / total('visited')
  }
  const rowOf = (week: string | null, among: readonly string[]): FirstSteps => ({
    week,
    visited: among.reduce((all, each) => all + (taken.get(`${each}:visited`) ?? 0), 0),
    shares: FIRST_STEPS.map((step) => shareOf(among, step)),
  })
  return [rowOf(null, cohortWeeks), ...cohortWeeks.map((week) => rowOf(week, [week]))]
}

/** The spans the page can show, in days. */
export const RANGES = [7, 30, 90] as const
export type RangeDays = (typeof RANGES)[number]

export interface Period {
  /** The last `days` days, today included. */
  current: number
  /** The `days` days before them. */
  previous: number
  /** The relative change, or null when there is nothing to compare with. */
  change: number | null
}

/** An event's total over the last `days` days, against the same span just before. */
export function period(rows: readonly UsageRow[], event: string, today: string, days: number): Period {
  const start = shiftDay(today, -(days - 1))
  const previousStart = shiftDay(start, -days)
  let current = 0
  let previous = 0
  for (const row of rows) {
    if (row.event !== event || row.day > today) continue
    if (row.day >= start) current += row.count
    else if (row.day >= previousStart) previous += row.count
  }
  return { current, previous, change: previous === 0 ? null : (current - previous) / previous }
}

export interface WeekPlayers {
  /** The week's Monday. */
  week: string
  players: number
  /** Of those, the ones whose first week it was. */
  newcomers: number
}

/** Players per week over the last `weeks` weeks, oldest first; the current week is not over yet. */
export function playersByWeek(rows: readonly UsageRow[], today: string, weeks = 12): WeekPlayers[] {
  const current = weekOf(today)
  const byWeek = new Map<string, WeekPlayers>()
  const order = Array.from({ length: weeks }, (_, index) => shiftDay(current, -7 * (weeks - 1 - index)))
  for (const week of order) byWeek.set(week, { week, players: 0, newcomers: 0 })
  for (const row of rows) {
    if (row.event !== 'returning') continue
    const entry = byWeek.get(weekOf(row.day))
    if (!entry) continue
    entry.players += row.count
    if (row.detail === entry.week) entry.newcomers += row.count
  }
  return order.map((week) => byWeek.get(week) ?? { week, players: 0, newcomers: 0 })
}

export interface CourseProgress {
  course: string
  started: number
  finished: number
  tests: number
}

/** Chapters started and finished and tests taken per course since `since`, the most started first. */
export function courseProgress(rows: readonly UsageRow[], since: string): CourseProgress[] {
  const fields = {
    'chapter-started': 'started',
    'chapter-finished': 'finished',
    'test-finished': 'tests',
  } as const
  const courses = new Map<string, CourseProgress>()
  for (const row of rows) {
    const field = fields[row.event as keyof typeof fields]
    if (field === undefined || row.day < since) continue
    const entry = courses.get(row.detail) ?? { course: row.detail, started: 0, finished: 0, tests: 0 }
    entry[field] += row.count
    courses.set(row.detail, entry)
  }
  return [...courses.values()].toSorted(
    (a, b) => b.started - a.started || b.finished - a.finished || a.course.localeCompare(b.course),
  )
}

export interface Arrivals {
  /** The link's source, or null for everyone who came another way. */
  source: string | null
  visitors: number
  accounts: number
}

/**
 * First-time visitors and new accounts since `since` by the link that brought them, the most accounts first, then
 * everyone else. An account can be made days after the visit, so in a short span it may outnumber its visitors.
 */
export function arrivals(rows: readonly UsageRow[], since: string): Arrivals[] {
  const bySource = new Map<string, { visitors: number; accounts: number }>()
  const rest = { visitors: 0, accounts: 0 }
  for (const { day, event, detail, count } of rows) {
    if (day < since) continue
    if (event === 'newcomer' && detail.endsWith(':visited')) rest.visitors += count
    else if (event === 'account-created') rest.accounts += count
    else if (event === 'came-from' || event === 'account-from') {
      const field = event === 'came-from' ? 'visitors' : 'accounts'
      const entry = bySource.get(detail) ?? { visitors: 0, accounts: 0 }
      entry[field] += count
      rest[field] -= count
      bySource.set(detail, entry)
    }
  }
  const linked = [...bySource]
    .map(([source, { visitors, accounts }]) => ({ source, visitors, accounts }))
    .toSorted(
      (a, b) => b.accounts - a.accounts || b.visitors - a.visitors || a.source.localeCompare(b.source),
    )
  const others = { visitors: Math.max(0, rest.visitors), accounts: Math.max(0, rest.accounts) }
  return others.visitors + others.accounts > 0 ? [...linked, { source: null, ...others }] : linked
}

/** An event's total since `since` per weekday, Monday first. */
export function weekdayTotals(rows: readonly UsageRow[], event: string, since: string): number[] {
  const totals = Array.from({ length: 7 }, () => 0)
  for (const row of rows)
    if (row.event === event && row.day >= since) {
      const weekday = (new Date(time(row.day)).getUTCDay() + 6) % 7
      totals[weekday] = (totals[weekday] ?? 0) + row.count
    }
  return totals
}
