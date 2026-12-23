import { isOwner } from './access'
import type { Deps, Env } from './env'
import { json } from './http'
import { dayOf } from './usage'

/**
 * GET /api/owner/stats: the owner's Stats page (docs/plans/accounts-and-cloud-save.md, Part 3). The usage counts of
 * the last months as stored, and account numbers read from the database; the page draws them.
 */

const DAY_MS = 24 * 60 * 60 * 1000
const WEEK_MS = 7 * DAY_MS
/** Long enough for the 90-day span and the 90 days before it, and for every cohort shown. */
export const STATS_DAYS = 190

export interface UsageRow {
  day: string
  event: string
  detail: string
  count: number
}

export interface AccountNumbers {
  accounts: number
  newThisWeek: number
  signedInThisWeek: number
  /** Ways in, by provider; an account with two counts in both. */
  byMethod: Record<string, number>
  saves: number
  savesThisWeek: number
}

const countOf = async (env: Env, query: string, ...values: unknown[]): Promise<number> =>
  (
    await env.DB.prepare(query)
      .bind(...values)
      .first<{ n: number }>()
  )?.n ?? 0

export async function accountNumbers(env: Env, now: number): Promise<AccountNumbers> {
  const weekAgo = now - WEEK_MS
  const methods = await env.DB.prepare(
    'SELECT provider, count(*) AS n FROM identities GROUP BY provider',
  ).all<{ provider: string; n: number }>()
  return {
    accounts: await countOf(env, 'SELECT count(*) AS n FROM accounts'),
    newThisWeek: await countOf(env, 'SELECT count(*) AS n FROM accounts WHERE created_at >= ?1', weekAgo),
    signedInThisWeek: await countOf(
      env,
      'SELECT count(*) AS n FROM accounts WHERE updated_at >= ?1',
      weekAgo,
    ),
    byMethod: Object.fromEntries(methods.results.map(({ provider, n }) => [provider, n])),
    saves: await countOf(env, 'SELECT count(*) AS n FROM saves'),
    savesThisWeek: await countOf(env, 'SELECT count(*) AS n FROM saves WHERE updated_at >= ?1', weekAgo),
  }
}

/** The Access settings, once the owner has set both; until then only this computer's server answers. */
const accessConfig = (env: Env) =>
  env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD
    ? { teamDomain: env.ACCESS_TEAM_DOMAIN, audience: env.ACCESS_AUD }
    : null

export async function ownerStats(request: Request, env: Env, deps: Deps): Promise<Response> {
  if (!(await isOwner(request, accessConfig(env), deps)))
    return json({ error: 'This page is for the owner.' }, { status: 403 })
  const now = deps.now()
  const usage = await env.DB.prepare(
    'SELECT day, event, detail, count FROM usage_daily WHERE day >= ?1 ORDER BY day',
  )
    .bind(dayOf(now - STATS_DAYS * DAY_MS))
    .all<UsageRow>()
  return json({ usage: usage.results, accounts: await accountNumbers(env, now), today: dayOf(now) })
}
