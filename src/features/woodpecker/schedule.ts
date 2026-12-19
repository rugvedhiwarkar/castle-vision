import { addDays, startOfDay } from '@/lib/time'
import type { WoodpeckerSet } from './model'

/**
 * Training schedules for Woodpecker sets: a daily puzzle goal on chosen weekdays
 * ("20 puzzles a day, Monday to Saturday"). Days are calendar days in local time, so
 * "today" means what it means to the player.
 */

/** 0 = Sunday … 6 = Saturday, as `Date#getDay`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export interface Schedule {
  perDay: number
  days: Weekday[]
}

/** Display order: Monday first. */
export const WEEKDAYS: readonly { day: Weekday; short: string; long: string }[] = [
  { day: 1, short: 'Mon', long: 'Monday' },
  { day: 2, short: 'Tue', long: 'Tuesday' },
  { day: 3, short: 'Wed', long: 'Wednesday' },
  { day: 4, short: 'Thu', long: 'Thursday' },
  { day: 5, short: 'Fri', long: 'Friday' },
  { day: 6, short: 'Sat', long: 'Saturday' },
  { day: 0, short: 'Sun', long: 'Sunday' },
]

export const PER_DAY_OPTIONS = [5, 10, 15, 20, 25, 30, 40, 50] as const
export const DEFAULT_SCHEDULE: Schedule = { perDay: 20, days: [1, 2, 3, 4, 5, 6] }

const DAY_MS = 86_400_000
/** How far back the streak and history look. */
const LOOKBACK_DAYS = 400

export { addDays, startOfDay }

export const isTrainingDay = (schedule: Schedule, at: number): boolean =>
  schedule.days.includes(new Date(at).getDay() as Weekday)

/** Attempts made on each local day, keyed by that day's midnight. */
export function attemptsPerDay(set: WoodpeckerSet): Map<number, number> {
  const counts = new Map<number, number>()
  for (const cycle of set.cycles) {
    for (const attempt of cycle.attempts) {
      if (attempt.at === null) continue
      const day = startOfDay(attempt.at)
      counts.set(day, (counts.get(day) ?? 0) + 1)
    }
  }
  return counts
}

export interface DailyProgress {
  /** Whether today is one of the schedule's training days. */
  trainingDay: boolean
  done: number
  goal: number
  met: boolean
}

export function todayProgress(set: WoodpeckerSet, schedule: Schedule, now: number): DailyProgress {
  const done = attemptsPerDay(set).get(startOfDay(now)) ?? 0
  return {
    trainingDay: isTrainingDay(schedule, now),
    done,
    goal: schedule.perDay,
    met: done >= schedule.perDay,
  }
}

/**
 * Consecutive training days on which the goal was met, counting back from today.
 * Today counts once met, but an unfinished today does not break the streak.
 */
export function streak(set: WoodpeckerSet, schedule: Schedule, now: number): number {
  if (schedule.days.length === 0) return 0
  const counts = attemptsPerDay(set)
  const firstDay = startOfDay(set.createdAt)
  let total = 0
  for (let offset = 0; offset < LOOKBACK_DAYS; offset++) {
    const day = addDays(now, -offset)
    if (day < firstDay) break
    if (!isTrainingDay(schedule, day)) continue
    const met = (counts.get(day) ?? 0) >= schedule.perDay
    if (met) total++
    else if (offset > 0) break
  }
  return total
}

/** `inactive`: before the set was created. */
export type DayStatus = 'done' | 'missed' | 'partial' | 'today' | 'upcoming' | 'rest' | 'inactive'

export interface WeekDay {
  day: number
  weekday: Weekday
  status: DayStatus
  done: number
}

/** The current Monday-to-Sunday week, for a calendar strip. */
export function currentWeek(set: WoodpeckerSet, schedule: Schedule, now: number): WeekDay[] {
  const counts = attemptsPerDay(set)
  const today = startOfDay(now)
  const mondayOffset = (new Date(now).getDay() + 6) % 7
  const created = startOfDay(set.createdAt)
  return Array.from({ length: 7 }, (_, index) => {
    const day = addDays(today, index - mondayOffset)
    const weekday = new Date(day).getDay() as Weekday
    const done = counts.get(day) ?? 0
    let status: DayStatus
    if (done >= schedule.perDay) status = 'done'
    else if (day < created) status = 'inactive'
    else if (!isTrainingDay(schedule, day)) status = 'rest'
    else if (day === today) status = 'today'
    else if (day > today) status = 'upcoming'
    else status = done > 0 ? 'partial' : 'missed'
    return { day, weekday, status, done }
  })
}

/**
 * When the current cycle will be finished if the player meets every daily goal from
 * today on (today's remaining goal included). `null` without training days.
 */
export function projectedFinish(
  remaining: number,
  schedule: Schedule,
  now: number,
  doneToday = 0,
): number | null {
  if (schedule.days.length === 0 || schedule.perDay <= 0) return null
  let left = remaining
  for (let offset = 0; offset < 7 * 520; offset++) {
    const day = addDays(now, offset)
    if (!isTrainingDay(schedule, day)) continue
    const capacity = offset === 0 ? Math.max(0, schedule.perDay - doneToday) : schedule.perDay
    left -= capacity
    if (left <= 0) return day
  }
  return null
}

/** Training days needed for `puzzles` at the schedule's pace. */
export const daysNeeded = (puzzles: number, schedule: Schedule): number =>
  schedule.perDay > 0 ? Math.ceil(puzzles / schedule.perDay) : Number.POSITIVE_INFINITY

export function describeDays(days: readonly Weekday[]): string {
  const ordered = WEEKDAYS.filter((weekday) => days.includes(weekday.day))
  if (ordered.length === 7) return 'every day'
  if (ordered.length === 0) return 'no days'
  // A single run of consecutive days (Monday-first) reads as a range: "Mon–Sat".
  const indices = ordered.map((weekday) => WEEKDAYS.indexOf(weekday))
  const consecutive = indices.every((index, i) => i === 0 || index === (indices[i - 1] ?? -2) + 1)
  if (consecutive && ordered.length > 2) return `${ordered[0]?.short}–${ordered.at(-1)?.short}`
  return ordered.map((weekday) => weekday.short).join(', ')
}

/** Days between two instants, rounded (for "in N days"). */
export const daysBetween = (from: number, to: number): number =>
  Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS)
