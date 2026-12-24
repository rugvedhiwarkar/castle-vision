import { describe, expect, it } from 'vitest'
import type { Deps, Env } from './env'
import { accountNumbers, ownerStats } from './ownerStats'
import { migrationFiles, sqliteDb } from './testing/sqlite'
import { receiveUsage } from './usage'

const NOW = Date.UTC(2026, 11, 20, 12)
const TODAY = '2026-12-20'
const DAY_MS = 24 * 60 * 60 * 1000

function setup() {
  const { db, sqlite } = sqliteDb()
  const env: Env = { DB: db, SESSION_SECRET: 'secret' }
  const deps: Deps = {
    fetch: async () => new Response(null, { status: 404 }),
    now: () => NOW,
    randomToken: () => 'token',
    newAccountId: () => 'a'.repeat(32),
  }
  const rows = () =>
    sqlite.prepare('SELECT day, event, detail, count FROM usage_daily ORDER BY day, event, detail').all()
  return { env, deps, sqlite, rows }
}

/** The day `back` days before now. */
const day = (back: number) => new Date(NOW - back * DAY_MS).toISOString().slice(0, 10)

const post = (body: unknown, origin = 'https://castlevision.app') =>
  new Request(`${origin}/api/usage`, { method: 'POST', body: JSON.stringify(body) })

describe('receiveUsage', () => {
  it('adds each device’s counts to the day’s totals', async () => {
    const { env, deps, rows } = setup()
    const batch = {
      days: [
        {
          day: TODAY,
          counts: [
            { event: 'app-opened', detail: 'tab-phone', count: 2 },
            { event: 'chapter-finished', detail: 'vienna', count: 1 },
            { event: 'returning', detail: '2026-12-07', count: 1 },
          ],
        },
      ],
    }
    expect((await receiveUsage(post(batch), env, deps)).status).toBe(200)
    await receiveUsage(post(batch), env, deps)
    expect(rows()).toEqual([
      { day: TODAY, event: 'app-opened', detail: 'tab-phone', count: 4 },
      { day: TODAY, event: 'chapter-finished', detail: 'vienna', count: 2 },
      { day: TODAY, event: 'returning', detail: '2026-12-07', count: 2 },
    ])
  })

  it('takes only events on the list, with the details they may carry', async () => {
    const { env, deps, rows } = setup()
    const one = (event: string, detail: string, count = 1) =>
      receiveUsage(post({ days: [{ day: TODAY, counts: [{ event, detail, count }] }] }), env, deps)
    const refused = [
      ['page-viewed', '', 1],
      ['app-opened', 'tab-fridge', 1],
      ['puzzle-solved', 'asha@example.com', 1],
      ['chapter-started', 'Not A Slug!', 1],
      ['returning', '2026-12-08', 1],
      ['newcomer', '2026-12-08:visited', 1],
      ['newcomer', '2026-12-07:left', 1],
      ['newcomer', '2026-12-07:visited:x', 1],
      ['toString', '', 1],
      ['signed-in', 'google', 1],
      ['account-created', 'google', 1],
      ['account-from', 'reddit', 1],
      ['sign-in-failed', 'failed', 1],
      ['puzzle-solved', '', 0],
      ['puzzle-solved', '', 1.5],
      ['puzzle-solved', '', 10_001],
    ] as const
    const answers = await Promise.all(refused.map(([event, detail, count]) => one(event, detail, count)))
    expect(answers.map((answer) => answer.status)).toEqual(refused.map(() => 400))
    expect(rows()).toEqual([])
    expect(
      (await receiveUsage(new Request('https://x/api/usage', { method: 'POST', body: '{' }), env, deps))
        .status,
    ).toBe(400)
  })

  it('drops days older than a week, or later than tomorrow, and says ok so the device lets go', async () => {
    const { env, deps, rows } = setup()
    const counts = [{ event: 'puzzle-solved', detail: '', count: 3 }]
    const response = await receiveUsage(
      post({ days: [day(8), day(7), day(-1), day(-2)].map((d) => ({ day: d, counts })) }),
      env,
      deps,
    )
    expect(await response.json()).toEqual({ ok: true })
    expect(rows()).toEqual([
      { day: day(7), event: 'puzzle-solved', detail: '', count: 3 },
      { day: day(-1), event: 'puzzle-solved', detail: '', count: 3 },
    ])
  })

  it('turns away a body larger than a batch can be', async () => {
    const { env, deps } = setup()
    const huge = new Request('https://castlevision.app/api/usage', {
      method: 'POST',
      body: 'x'.repeat(70_000),
    })
    expect((await receiveUsage(huge, env, deps)).status).toBe(413)
  })
})

describe('ownerStats', () => {
  it('answers on this computer’s own server, and refuses the live site without Access', async () => {
    const { env, deps } = setup()
    await receiveUsage(
      post({ days: [{ day: TODAY, counts: [{ event: 'review-opened', detail: '', count: 5 }] }] }),
      env,
      deps,
    )
    const local = await ownerStats(new Request('http://localhost:8788/api/owner/stats'), env, deps)
    expect(local.status).toBe(200)
    expect(await local.json()).toMatchObject({
      today: TODAY,
      usage: [{ day: TODAY, event: 'review-opened', detail: '', count: 5 }],
      accounts: { accounts: 0, saves: 0, byMethod: {} },
    })
    const live = new Request('https://castlevision.app/api/owner/stats', {
      headers: { 'cf-access-jwt-assertion': 'a.b.c' },
    })
    expect((await ownerStats(live, env, deps)).status).toBe(403)
    const configured = { ...env, ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com', ACCESS_AUD: 'aud' }
    expect((await ownerStats(live, configured, deps)).status).toBe(403)
  })

  it('counts accounts, their ways in and their saves, this week and in all', async () => {
    const { env, sqlite } = setup()
    const old = NOW - 30 * DAY_MS
    const recent = NOW - DAY_MS
    const account = sqlite.prepare(
      'INSERT INTO accounts (id, name, avatar_url, created_at, updated_at) VALUES (?, ?, NULL, ?, ?)',
    )
    account.run('a1', 'Asha', old, recent)
    account.run('a2', 'Ben', recent, recent)
    account.run('a3', 'Chen', old, old)
    const identity = sqlite.prepare(
      'INSERT INTO identities (provider, user_id, account_id, name, created_at) VALUES (?, ?, ?, ?, 0)',
    )
    identity.run('google', 'g1', 'a1', 'Asha')
    identity.run('lichess', 'l1', 'a1', 'asha')
    identity.run('google', 'g2', 'a2', 'Ben')
    identity.run('discord', 'd3', 'a3', 'Chen')
    sqlite
      .prepare('INSERT INTO saves (account_id, revision, last_write, updated_at) VALUES (?, 1, ?, ?)')
      .run('a1', 'w', recent)
    expect(await accountNumbers(env, NOW)).toEqual({
      accounts: 3,
      newThisWeek: 1,
      signedInThisWeek: 2,
      byMethod: { discord: 1, google: 2, lichess: 1 },
      saves: 1,
      savesThisWeek: 1,
    })
    expect(migrationFiles().at(-1)).toBe('0004_usage.sql')
  })
})
