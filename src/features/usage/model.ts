/**
 * A device's usage counts before they are sent (docs/plans/accounts-and-cloud-save.md, Part 3): per UTC day, the
 * number of times each event happened. Sent soon after, then forgotten; nothing else is kept but the week this device
 * was first used, which tells whether players come back, and how far a new device has got (docs/plans/sign-in-wall.md).
 */

/** How far a new device gets, each step counted once; the server keeps the same list. */
export const NEWCOMER_STEPS = [
  'visited',
  'past-welcome',
  'trained',
  'pressed-sign-in',
  'next-day',
  'next-week',
] as const
export type NewcomerStep = (typeof NEWCOMER_STEPS)[number]

/** What counts as having trained: something finished, not just opened. */
const TRAINING: ReadonlySet<string> = new Set([
  'chapter-finished',
  'test-finished',
  'puzzle-solved',
  'game-finished',
  'playout-finished',
])

export interface UsageState {
  /** The player's switch in Preferences; on by default. */
  share: boolean
  /** The Monday of the week this device was first used. */
  firstWeek: string | null
  /** The Monday of the last week this device counted itself as returning. */
  activeWeek: string | null
  /** A device first used since newcomers are followed: its first day and the steps already counted. */
  newcomer: { firstDay: string; steps: NewcomerStep[] } | null
  /** The first of our links that brought this device here, remembered so an account it makes counts for that link. */
  source: string | null
  /** Day, then `event|detail`, then how many times. */
  days: Record<string, Record<string, number>>
}

export const NO_USAGE: UsageState = {
  share: true,
  firstWeek: null,
  activeWeek: null,
  newcomer: null,
  source: null,
  days: {},
}

const DAY_MS = 24 * 60 * 60 * 1000
/** The server takes days back to a week ago; older ones are dropped here too. */
export const DAYS_KEPT = 7

export const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10)

/** The Monday of `at`'s week, in UTC. */
export function weekOf(at: number): string {
  const weekday = (new Date(at).getUTCDay() + 6) % 7
  return dayOf(at - weekday * DAY_MS)
}

const keyOf = (event: string, detail: string): string => `${event}|${detail}`

function added(state: UsageState, at: number, event: string, detail: string, times = 1): UsageState {
  if (!state.share || times <= 0) return state
  const day = dayOf(at)
  const counts = state.days[day] ?? {}
  const key = keyOf(event, detail)
  return { ...state, days: { ...state.days, [day]: { ...counts, [key]: (counts[key] ?? 0) + times } } }
}

/** Counts a step the first time a new device takes it, under the week the device was first used. */
export function withStep(state: UsageState, at: number, step: NewcomerStep): UsageState {
  const { newcomer } = state
  if (!state.share || !newcomer || newcomer.steps.includes(step)) return state
  const week = weekOf(Date.parse(newcomer.firstDay))
  return added(
    { ...state, newcomer: { ...newcomer, steps: [...newcomer.steps, step] } },
    at,
    'newcomer',
    `${week}:${step}`,
  )
}

export function withCount(
  state: UsageState,
  at: number,
  event: string,
  detail: string,
  times = 1,
): UsageState {
  const counted = added(state, at, event, detail, times)
  return counted !== state && TRAINING.has(event) ? withStep(counted, at, 'trained') : counted
}

/** The step a visit `age` days after the first is, if any. */
const visitStep = (age: number): NewcomerStep | null => {
  if (age === 0) return 'visited'
  if (age === 1) return 'next-day'
  return age >= 7 && age < 14 ? 'next-week' : null
}

/**
 * Counts this device once a week as a player of its first week who came back, and follows a new one's first steps.
 * `known` marks a device already trained on before it was counted, which is no newcomer.
 */
export function withVisit(state: UsageState, at: number, known = false): UsageState {
  const week = weekOf(at)
  const today = dayOf(at)
  let next = state
  if (state.firstWeek === null)
    next = { ...state, firstWeek: week, newcomer: known ? null : { firstDay: today, steps: [] } }
  if (next.activeWeek !== week)
    next = withCount({ ...next, activeWeek: week }, at, 'returning', next.firstWeek ?? week)
  if (!next.newcomer) return next
  const step = visitStep((Date.parse(today) - Date.parse(next.newcomer.firstDay)) / DAY_MS)
  return step ? withStep(next, at, step) : next
}

/** Counts the link a player first came by. Later links, and players who trained here before (`known`), change nothing. */
export function withSource(state: UsageState, at: number, source: string | null, known = false): UsageState {
  if (source === null || known || !state.share || state.source !== null) return state
  return added({ ...state, source }, at, 'came-from', source)
}

export interface UsageBatch {
  days: { day: string; counts: { event: string; detail: string; count: number }[] }[]
}

/** The days still worth sending, today's counts so far included: a visitor may never be back to send them. */
export function batchOf(state: UsageState, at: number): UsageBatch | null {
  const oldest = dayOf(at - DAYS_KEPT * DAY_MS)
  const days = Object.entries(state.days)
    .filter(([day]) => day >= oldest)
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([day, counts]) => ({
      day,
      counts: Object.entries(counts).map(([key, count]) => {
        const split = key.indexOf('|')
        return { event: key.slice(0, split), detail: key.slice(split + 1), count }
      }),
    }))
    .filter(({ counts }) => counts.length > 0)
  return days.length > 0 ? { days } : null
}

/** Puts back the counts of a batch that did not arrive, beside any made since; none if sharing was turned off. */
export function withBatch(state: UsageState, batch: UsageBatch): UsageState {
  if (!state.share) return state
  const days = { ...state.days }
  for (const { day, counts } of batch.days) {
    const kept = { ...days[day] }
    for (const { event, detail, count } of counts) {
      const key = keyOf(event, detail)
      kept[key] = (kept[key] ?? 0) + count
    }
    days[day] = kept
  }
  return { ...state, days }
}

/** Turning the switch off also forgets what was waiting to be sent, and the link the player came by. */
export const withSharing = (state: UsageState, share: boolean): UsageState =>
  share ? { ...state, share } : { ...state, share, source: null, days: {} }
