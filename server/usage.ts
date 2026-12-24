import { z } from 'zod'
import type { Database, Deps, Env } from './env'
import { json } from './http'

/**
 * Anonymous usage counts (docs/plans/accounts-and-cloud-save.md, Part 3): `POST /api/usage` takes a device's counts
 * for the last few days and adds them to `usage_daily`. The request is read for its counts alone: no cookie, account,
 * device id or address is looked at or kept. Each event is on a fixed list, with the details it may carry.
 */

const DAY = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 24 * 60 * 60 * 1000
/** How far back a device may still send a day it could not send then. */
export const USAGE_DAYS_KEPT = 7
const MAX_BODY_BYTES = 64 * 1024

const none = z.literal('')
/** A course's id: the app's own, from a list the server does not keep. */
const slug = z.string().regex(/^[a-z0-9-]{1,40}$/)
const monday = z
  .string()
  .regex(DAY)
  .refine((day) => new Date(`${day}T00:00:00Z`).getUTCDay() === 1)

const provider = z.enum(['discord', 'google', 'lichess'])
const newcomerStep = z.enum([
  'visited',
  'past-welcome',
  'trained',
  'pressed-sign-in',
  'next-day',
  'next-week',
])

/** The links we post, and codes given to clubs and creators; the app's list (src/features/usage/source.ts) must match. */
export const linkSource = z
  .string()
  .regex(
    /^(?:youtube|instagram|reddit|lichess|hacker-news|product-hunt|discord|github|daily|(?:club|creator)-[a-z0-9]{1,24})$/,
  )

/** Every event the app may count, with what its detail may be; the app's list (src/features/usage) must match. */
export const USAGE_EVENTS = {
  /** Installed app or browser tab, on a phone, tablet or computer. */
  'app-opened': z.enum([
    'app-phone',
    'app-tablet',
    'app-computer',
    'tab-phone',
    'tab-tablet',
    'tab-computer',
  ]),
  /** The level band the welcome settled on, or none. */
  'welcome-finished': z.enum(['new', 'beginner', 'improving', 'club', 'strong', 'none']),
  'chapter-started': slug,
  'chapter-finished': slug,
  'test-finished': slug,
  'puzzle-solved': none,
  /** The Daily Puzzle, solved or with its solution shown. */
  'daily-finished': z.enum(['solved', 'shown']),
  /** Its result sent or copied. */
  'daily-shared': none,
  'woodpecker-set-finished': none,
  'game-finished': z.enum(['maia', 'coach']),
  /** Counted per game imported, by where they came from. */
  'games-imported': z.enum(['lichess', 'chesscom', 'pgn']),
  'review-opened': none,
  'coach-asked': none,
  'playout-finished': none,
  'sign-in-pressed': provider,
  /** A page that needs an account, shown to someone without one. */
  'sign-in-asked': z.enum(['courses', 'games', 'plan', 'stats', 'woodpecker', 'blunders']),
  /** The link that brought a new player here, once a device. */
  'came-from': linkSource,
  /** Counted by the server, as are the three below. */
  'signed-in': provider,
  /** A first sign-in, which made the account. */
  'account-created': provider,
  /** The link that had brought the player who made it, if one of ours did. */
  'account-from': linkSource,
  /** Why a sign-in that was started came to nothing; one given up at the provider is never heard of again. */
  'sign-in-failed': z.enum(['cancelled', 'failed']),
  /** A new device's step, counted once each, after the Monday of the week it was first used. */
  newcomer: z.string().refine((detail) => {
    const [week, step, ...rest] = detail.split(':')
    return rest.length === 0 && monday.safeParse(week).success && newcomerStep.safeParse(step).success
  }),
  /** Once a week per device: the Monday of the week it was first used. */
  returning: monday,
} as const satisfies Record<string, z.ZodType<string>>

export type UsageEvent = keyof typeof USAGE_EVENTS

/** Counted by the server alone, which sees them happen: a device sending one is refused. */
const SERVER_EVENTS: ReadonlySet<string> = new Set<UsageEvent>([
  'signed-in',
  'account-created',
  'account-from',
  'sign-in-failed',
])

const countSchema = z
  .object({
    event: z.string(),
    detail: z.string().max(40),
    count: z.number().int().min(1).max(10_000),
  })
  .refine(({ event, detail }) => {
    if (SERVER_EVENTS.has(event)) return false
    const rule = Object.hasOwn(USAGE_EVENTS, event) ? USAGE_EVENTS[event as UsageEvent] : undefined
    return rule?.safeParse(detail).success === true
  })

const batchSchema = z.object({
  days: z
    .array(z.object({ day: z.string().regex(DAY), counts: z.array(countSchema).min(1).max(200) }))
    .min(1)
    .max(USAGE_DAYS_KEPT + 1),
})

export const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10)

/** From a week ago to tomorrow: a device's clock may be a day ahead, and a device away a week sends nothing older. */
function acceptedDays(now: number): Set<string> {
  const days = new Set<string>()
  for (let back = -1; back <= USAGE_DAYS_KEPT; back += 1) days.add(dayOf(now - back * DAY_MS))
  return days
}

export async function addUsage(db: Database, days: z.output<typeof batchSchema>['days']): Promise<void> {
  const add = db.prepare(
    `INSERT INTO usage_daily (day, event, detail, count) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (day, event, detail) DO UPDATE SET count = count + excluded.count`,
  )
  const statements = days.flatMap(({ day, counts }) =>
    counts.map(({ event, detail, count }) => add.bind(day, event, detail, count)),
  )
  await db.batch(statements)
}

/** POST /api/usage with `{ days: [{ day, counts: [{ event, detail, count }] }] }`. */
export async function receiveUsage(request: Request, env: Env, deps: Deps): Promise<Response> {
  const declared = Number(request.headers.get('content-length') ?? 0)
  if (declared > MAX_BODY_BYTES) return json({ error: 'Too large.' }, { status: 413 })
  const text = await request.text()
  if (text.length > MAX_BODY_BYTES) return json({ error: 'Too large.' }, { status: 413 })
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return json({ error: 'Not JSON.' }, { status: 400 })
  }
  const parsed = batchSchema.safeParse(body)
  if (!parsed.success) return json({ error: 'Not usage counts.' }, { status: 400 })
  const accepted = acceptedDays(deps.now())
  const days = parsed.data.days.filter(({ day }) => accepted.has(day))
  if (days.length > 0) await addUsage(env.DB, days)
  // Days too old are dropped, not refused, so the device lets go of them.
  return json({ ok: true })
}
