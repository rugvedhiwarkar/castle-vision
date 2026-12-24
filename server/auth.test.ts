import { describe, expect, it } from 'vitest'
import { ACCOUNT_ID, createAccount } from './accounts'
import { currentAccount, deleteAccount, finishSignIn, signOut, startSignIn, unlinkIdentity } from './auth'
import { OAUTH_COOKIE, sessionCookie } from './cookies'
import { avatarUrl } from './discord'
import { whenConfigured, type Deps, type Env } from './env'
import { codeChallenge, type ProviderId } from './oauth'
import { UNUSED_AFTER_MS } from './retention'
import { signSession, verifySession } from './session'
import { migrationFiles, sqliteDb } from './testing/sqlite'

const PROFILE = '0f8fad5b-d9cb-469f-a165-70867728950e'
const OTHER_PROFILE = '9b2c1f0e-1111-4222-8333-444455556666'
const ORIGIN = 'https://castlevision.app'
const NOW = 1_800_000_000_000
const VERIFIER = 'state-1state-1'

const DISCORD_ASHA = { id: '80351110224678912', username: 'asha', global_name: 'Asha', avatar: 'abc' }
const GOOGLE_ASHA = { sub: '1098765', name: 'Asha Rao', picture: 'https://lh3.googleusercontent.com/a/asha' }
const LICHESS_ASHA = { id: 'asharao', username: 'AshaRao' }

/** Each provider answering the code exchange and who signed in, as the given player; Lichess revocations recorded. */
function providersAs(
  people: { discord?: object; google?: object; lichess?: object } = {
    discord: DISCORD_ASHA,
    google: GOOGLE_ASHA,
    lichess: LICHESS_ASHA,
  },
) {
  const revoked: string[] = []
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input)
    if (url === 'https://discord.com/api/v10/oauth2/token' || url === 'https://oauth2.googleapis.com/token')
      return Response.json({ access_token: 'token-1', token_type: 'Bearer' })
    if (url === 'https://lichess.org/api/token') {
      if (init?.method === 'DELETE') {
        revoked.push(new Headers(init.headers).get('authorization') ?? '')
        return new Response(null, { status: 204 })
      }
      return Response.json({ access_token: 'lichess-token', token_type: 'Bearer' })
    }
    const user =
      url === 'https://discord.com/api/v10/users/@me'
        ? people.discord
        : url === 'https://openidconnect.googleapis.com/v1/userinfo'
          ? people.google
          : url === 'https://lichess.org/api/account'
            ? people.lichess
            : undefined
    return user ? Response.json(user) : new Response(null, { status: 404 })
  }
  return { fetch: fetchImpl, revoked }
}

function setup({ google = true }: { google?: boolean } = {}) {
  const { db, sqlite } = sqliteDb()
  const env: Env = {
    DB: db,
    SESSION_SECRET: 'a long random session secret',
    DISCORD_CLIENT_ID: 'discord-client',
    DISCORD_CLIENT_SECRET: 'discord-secret',
    ...(google ? { GOOGLE_CLIENT_ID: 'google-client', GOOGLE_CLIENT_SECRET: 'google-secret' } : {}),
  }
  let accounts = 0
  const deps: Deps = {
    fetch: providersAs().fetch,
    now: () => NOW,
    randomToken: () => 'state-1',
    newAccountId: () => (accounts += 1).toString(16).padStart(32, 'a'),
  }
  return { env, deps, sqlite }
}

const cookiesOf = (response: Response): string[] => response.headers.getSetCookie()
const cookieValue = (response: Response, name: string): string | undefined => {
  const cookie = cookiesOf(response).find((each) => each.startsWith(`${name}=`))
  return cookie && decodeURIComponent(cookie.slice(name.length + 1).split(';')[0] ?? '')
}
const resultOf = (response: Response) => {
  const location = new URL(response.headers.get('location') ?? '', ORIGIN)
  return {
    path: location.pathname,
    account: location.searchParams.get('account'),
    with: location.searchParams.get('with'),
  }
}

const start = (provider: string, query: string, env: Env, deps: Deps) =>
  startSignIn(new Request(`${ORIGIN}/api/auth/${provider}/start?${query}`), env, deps, provider)

/** The provider's redirect back to us, carrying the state cookie and any session cookies given. */
const callback = (provider: string, query: string, cookies: Record<string, string>) =>
  new Request(`${ORIGIN}/api/auth/${provider}/callback?${query}`, {
    headers: {
      cookie: Object.entries(cookies)
        .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
        .join('; '),
    },
  })

/** A whole sign-in (or link) from the profile, returning the finishing response. */
async function signIn(
  provider: ProviderId,
  env: Env,
  deps: Deps,
  { profile = PROFILE, link = false, session }: { profile?: string; link?: boolean; session?: string } = {},
) {
  const started = await start(provider, `profile=${profile}${link ? '&link=1' : ''}`, env, deps)
  return finishSignIn(
    callback(provider, 'code=c1&state=state-1', {
      [OAUTH_COOKIE]: cookieValue(started, OAUTH_COOKIE) ?? '',
      ...(session === undefined ? {} : { [sessionCookie(profile)]: session }),
    }),
    env,
    deps,
    provider,
  )
}

const sessionOf = (response: Response, profile = PROFILE) =>
  cookieValue(response, sessionCookie(profile)) ?? ''

/** A request from `profile`, carrying its session cookie when given one. */
const asking = (method: string, session?: string, profile = PROFILE, body?: unknown) =>
  new Request(`${ORIGIN}/api/me`, {
    method,
    headers: {
      'x-castle-profile': profile,
      ...(session === undefined
        ? {}
        : { cookie: `${sessionCookie(profile)}=${encodeURIComponent(session)}` }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })

interface MeBody {
  account: {
    id: string
    name: string
    avatarUrl: string | null
    identities: { provider: string; name: string }[]
  } | null
  providers: string[]
}

const me = async (env: Env, deps: Deps, session?: string, profile = PROFILE): Promise<MeBody> =>
  (await currentAccount(asking('GET', session, profile), env, deps)).json() as Promise<MeBody>

const count = (sqlite: ReturnType<typeof setup>['sqlite'], table: 'accounts' | 'identities') =>
  (sqlite.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n

describe('startSignIn', () => {
  it('sends the player to Discord asking only for identify, with a state remembered in a cookie', async () => {
    const { env, deps } = setup()
    const response = await start('discord', `profile=${PROFILE}`, env, deps)
    const location = new URL(response.headers.get('location') ?? '')
    expect(location.origin + location.pathname).toBe('https://discord.com/oauth2/authorize')
    expect(Object.fromEntries(location.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'discord-client',
      scope: 'identify',
      state: 'state-1',
      redirect_uri: `${ORIGIN}/api/auth/discord/callback`,
    })
    expect(cookiesOf(response)[0]).toMatch(
      /^cv_oauth=state-1\.0f8fad5b[^;]*\.discord\.sign-in\.state-1state-1\.profile; Path=\/api\/auth; Max-Age=600; HttpOnly; SameSite=Lax; Secure$/,
    )
  })

  it('asks Google for openid and profile only, with PKCE, letting the player choose an account', async () => {
    const { env, deps } = setup()
    const response = await start('google', `profile=${PROFILE}`, env, deps)
    const location = new URL(response.headers.get('location') ?? '')
    expect(location.origin + location.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(Object.fromEntries(location.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'google-client',
      scope: 'openid profile',
      redirect_uri: `${ORIGIN}/api/auth/google/callback`,
      code_challenge_method: 'S256',
      code_challenge: await codeChallenge(VERIFIER),
      state: 'state-1',
      prompt: 'select_account',
    })
  })

  it('asks Lichess for no scopes, with PKCE', async () => {
    const { env, deps } = setup()
    const response = await start('lichess', `profile=${PROFILE}`, env, deps)
    const location = new URL(response.headers.get('location') ?? '')
    expect(location.origin + location.pathname).toBe('https://lichess.org/oauth')
    expect(location.searchParams.has('scope')).toBe(false)
    expect(location.searchParams.get('client_id')).toBe('castle-vision')
    expect(location.searchParams.get('code_challenge')).toBe(await codeChallenge(VERIFIER))
  })

  it('remembers a link request, and signs in a device’s first profile, whose id is `default`', async () => {
    const { env, deps } = setup()
    const linking = await start('google', `profile=${PROFILE}&link=1`, env, deps)
    expect(cookieValue(linking, OAUTH_COOKIE)).toContain('.google.link.')
    expect((await start('discord', 'profile=default', env, deps)).status).toBe(302)
  })

  it('refuses an unknown provider or profile, and says when a provider is not set up here', async () => {
    const { env, deps } = setup({ google: false })
    expect((await start('apple', `profile=${PROFILE}`, env, deps)).status).toBe(404)
    expect((await start('discord', 'profile=nope', env, deps)).status).toBe(400)
    expect(resultOf(await start('google', `profile=${PROFILE}`, env, deps))).toEqual({
      path: '/profile',
      account: 'unavailable',
      with: 'google',
    })
  })
})

describe('finishSignIn', () => {
  it('comes back to the welcome when it started there, and to the profile page otherwise', async () => {
    const { env, deps } = setup({ google: false })
    const fromWelcome = await start('discord', `profile=${PROFILE}&return=welcome`, env, deps)
    const state = cookieValue(fromWelcome, OAUTH_COOKIE) ?? ''
    const back = (query: string, cookie = state) =>
      finishSignIn(callback('discord', query, { [OAUTH_COOKIE]: cookie }), env, deps, 'discord')
    expect(resultOf(await back('code=c1&state=state-1'))).toEqual({
      path: '/welcome',
      account: 'signed-in',
      with: 'discord',
    })
    expect(resultOf(await back('error=access_denied&state=state-1')).path).toBe('/welcome')
    expect(resultOf(await start('google', `profile=${PROFILE}&return=welcome`, env, deps)).path).toBe(
      '/welcome',
    )
    // Only the app's own pages: anything else in the address comes back to the profile page.
    const elsewhere = await start('discord', `profile=${PROFILE}&return=https://evil.example`, env, deps)
    expect(cookieValue(elsewhere, OAUTH_COOKIE)).toMatch(/\.profile$/)
    // A sign-in begun before the return page was remembered still finishes, on the profile page.
    const older = state.split('.').slice(0, 5).join('.')
    expect(resultOf(await back('code=c1&state=state-1', older))).toMatchObject({
      path: '/profile',
      account: 'signed-in',
    })
    expect(resultOf(await back('code=c1&state=state-1', `${state}.extra`)).account).toBe('expired')
  })

  it('makes an account on a first sign-in and signs the profile in', async () => {
    const { env, deps, sqlite } = setup()
    // An account nobody has used for two years: any sign-in deletes it (the two-year rule).
    await createAccount(env.DB, {
      id: 'f'.repeat(32),
      provider: 'google',
      user: { id: 'gone', name: 'Gone', avatarUrl: null },
      now: NOW - UNUSED_AFTER_MS - 1,
    })
    const response = await signIn('discord', env, deps)
    expect(resultOf(response)).toEqual({ path: '/profile', account: 'signed-in', with: 'discord' })
    expect(cookiesOf(response).find((cookie) => cookie.startsWith(sessionCookie(PROFILE)))).toContain(
      'HttpOnly',
    )
    expect(cookiesOf(response).some((cookie) => cookie.startsWith(`${OAUTH_COOKIE}=;`))).toBe(true)
    expect((await me(env, deps, sessionOf(response))).account).toEqual({
      id: expect.stringMatching(ACCOUNT_ID),
      name: 'Asha',
      avatarUrl: avatarUrl(DISCORD_ASHA.id, 'abc'),
      identities: [{ provider: 'discord', name: 'Asha' }],
    })
    expect(count(sqlite, 'accounts')).toBe(1)
    expect(sqlite.prepare('SELECT event, detail, count FROM usage_daily').all()).toEqual([
      { event: 'account-created', detail: 'discord', count: 1 },
      { event: 'signed-in', detail: 'discord', count: 1 },
    ])
  })

  it('counts a new account for the link that brought the player, and only for a link of ours', async () => {
    const { env, deps, sqlite } = setup()
    const signInBy = async (via: string) => {
      const started = await start('discord', `profile=${PROFILE}&via=${via}`, env, deps)
      const cookie = cookieValue(started, OAUTH_COOKIE) ?? ''
      const request = callback('discord', 'code=c1&state=state-1', { [OAUTH_COOKIE]: cookie })
      return resultOf(await finishSignIn(request, env, deps, 'discord')).account
    }
    const counted = () =>
      sqlite.prepare("SELECT detail, count FROM usage_daily WHERE event = 'account-from'").all()
    expect(await signInBy('club-pune')).toBe('signed-in')
    expect(counted()).toEqual([{ detail: 'club-pune', count: 1 }])
    // The account exists now, so coming by another link makes nothing new to count.
    expect(await signInBy('reddit')).toBe('signed-in')
    expect(counted()).toEqual([{ detail: 'club-pune', count: 1 }])
    const unknown = await start('discord', `profile=${PROFILE}&via=evil.example`, env, deps)
    expect(cookieValue(unknown, OAUTH_COOKIE)).toMatch(/\.profile$/)
  })

  it('opens the same account on later sign-ins, showing how the player last signed in', async () => {
    const { env, deps } = setup()
    const first = sessionOf(await signIn('google', env, deps))
    const renamed = { ...deps, fetch: providersAs({ google: { ...GOOGLE_ASHA, name: 'Asha R.' } }).fetch }
    const second = sessionOf(await signIn('google', env, renamed))
    const before = (await me(env, deps, first)).account
    expect((await me(env, deps, second)).account).toMatchObject({
      id: before?.id,
      name: 'Asha R.',
      avatarUrl: GOOGLE_ASHA.picture,
      identities: [{ provider: 'google', name: 'Asha R.' }],
    })
  })

  it('reads who signed in with Lichess, shows no picture, and revokes the token at once', async () => {
    const { env, deps } = setup()
    const lichess = providersAs()
    const session = sessionOf(await signIn('lichess', env, { ...deps, fetch: lichess.fetch }))
    expect((await me(env, deps, session)).account).toMatchObject({ name: 'AshaRao', avatarUrl: null })
    expect(lichess.revoked).toEqual(['Bearer lichess-token'])

    const silent = providersAs({})
    expect(resultOf(await signIn('lichess', env, { ...deps, fetch: silent.fetch })).account).toBe('failed')
    expect(silent.revoked).toEqual(['Bearer lichess-token'])
  })

  it('refuses a forged state, a state for another provider, and a cancelled or refused sign-in', async () => {
    const { env, deps, sqlite } = setup()
    const state = cookieValue(await start('discord', `profile=${PROFILE}`, env, deps), OAUTH_COOKIE) ?? ''
    const finish = async (provider: string, query: string, using = deps) =>
      resultOf(await finishSignIn(callback(provider, query, { [OAUTH_COOKIE]: state }), env, using, provider))
        .account
    expect(await finish('discord', 'code=c1&state=forged')).toBe('expired')
    expect(await finish('google', 'code=c1&state=state-1')).toBe('expired')
    expect(await finish('discord', 'error=access_denied&state=state-1')).toBe('cancelled')
    const refusing = {
      ...deps,
      fetch: async () => Response.json({ error: 'invalid_grant' }, { status: 400 }),
    }
    expect(await finish('discord', 'code=c1&state=state-1', refusing)).toBe('failed')
    expect(count(sqlite, 'accounts')).toBe(0)
    // Forged returns are not counted: nobody was signing in.
    expect(sqlite.prepare('SELECT event, detail, count FROM usage_daily ORDER BY detail').all()).toEqual([
      { event: 'sign-in-failed', detail: 'cancelled', count: 1 },
      { event: 'sign-in-failed', detail: 'failed', count: 1 },
    ])
  })
})

describe('ways to sign in', () => {
  it('adds another way to the signed-in account, which then opens it on its own', async () => {
    const { env, deps } = setup()
    const session = sessionOf(await signIn('discord', env, deps))
    expect(resultOf(await signIn('google', env, deps, { link: true, session }))).toMatchObject({
      account: 'linked',
      with: 'google',
    })
    const account = (await me(env, deps, session)).account
    expect(account?.identities).toEqual([
      { provider: 'discord', name: 'Asha' },
      { provider: 'google', name: 'Asha Rao' },
    ])
    const viaGoogle = sessionOf(await signIn('google', env, deps, { profile: OTHER_PROFILE }), OTHER_PROFILE)
    expect((await me(env, deps, viaGoogle, OTHER_PROFILE)).account?.id).toBe(account?.id)
  })

  it('refuses a way in that already opens another account, and linking while signed out', async () => {
    const { env, deps } = setup()
    await signIn('google', env, deps, { profile: OTHER_PROFILE })
    const session = sessionOf(await signIn('discord', env, deps))
    expect(resultOf(await signIn('google', env, deps, { link: true, session })).account).toBe('taken')
    expect((await me(env, deps, session)).account?.identities).toHaveLength(1)
    expect(resultOf(await signIn('lichess', env, deps, { link: true })).account).toBe('expired')
  })

  it('keeps one way in per provider, and never removes the last provider', async () => {
    const { env, deps, sqlite } = setup()
    const session = sessionOf(await signIn('discord', env, deps))
    // The account's Discord is another one than the one now signing in to be added.
    sqlite.prepare("UPDATE identities SET user_id = 'other'").run()
    expect(resultOf(await signIn('discord', env, deps, { link: true, session })).account).toBe('has-one')
    expect(count(sqlite, 'identities')).toBe(1)

    // An account that got two of the same before that was refused.
    sqlite
      .prepare(
        "INSERT INTO identities SELECT provider, 'second', account_id, name, created_at FROM identities",
      )
      .run()
    const unlink = () => unlinkIdentity(asking('POST', session, PROFILE, { provider: 'discord' }), env, deps)
    expect((await unlink()).status).toBe(409)
    expect(count(sqlite, 'identities')).toBe(2)
  })

  it('removes a way in while another remains', async () => {
    const { env, deps } = setup()
    const session = sessionOf(await signIn('discord', env, deps))
    await signIn('lichess', env, deps, { link: true, session })
    const unlink = (provider: unknown, as: string | undefined) =>
      unlinkIdentity(asking('POST', as, PROFILE, { provider }), env, deps)

    const removed = await unlink('discord', session)
    expect(removed.status).toBe(200)
    expect(await removed.json()).toMatchObject({ account: { identities: [{ provider: 'lichess' }] } })
    expect((await unlink('lichess', session)).status).toBe(409)
    expect((await unlink('google', session)).status).toBe(404)
    expect((await unlink('apple', session)).status).toBe(400)
    expect((await unlink('lichess', undefined)).status).toBe(401)
  })
})

describe('the account', () => {
  it('answers who is signed in on the profile, and the ways to sign in offered here', async () => {
    const { env, deps } = setup({ google: false })
    const session = sessionOf(await signIn('discord', env, deps))
    expect((await me(env, deps)).providers).toEqual(['discord', 'lichess'])
    expect((await me(env, deps, session)).account?.name).toBe('Asha')
    expect((await me(env, deps, `${session}x`)).account).toBeNull()
    // Another profile on the device presenting this profile's session is not signed in.
    const borrowed = new Request(`${ORIGIN}/api/me`, {
      headers: { 'x-castle-profile': OTHER_PROFILE, cookie: `${sessionCookie(PROFILE)}=${session}` },
    })
    expect(await (await currentAccount(borrowed, env, deps)).json()).toMatchObject({ account: null })
  })

  it('signs out by forgetting the session cookie', () => {
    const response = signOut(asking('POST'))
    expect(cookiesOf(response)[0]).toMatch(new RegExp(`^${sessionCookie(PROFILE)}=; Path=/api; Max-Age=0`))
  })

  it('deletes the account with every way in, and keeps its old sessions refused after a new sign-in', async () => {
    const { env, deps, sqlite } = setup()
    const old = sessionOf(await signIn('discord', env, deps))
    await signIn('lichess', env, deps, { link: true, session: old })
    expect((await deleteAccount(asking('DELETE', old), env, deps)).status).toBe(200)
    expect(count(sqlite, 'accounts') + count(sqlite, 'identities')).toBe(0)
    expect((await deleteAccount(asking('DELETE', old), env, deps)).status).toBe(401)
    const fresh = sessionOf(await signIn('discord', env, deps))
    expect((await me(env, deps, old)).account).toBeNull()
    expect((await me(env, deps, fresh)).account?.identities).toEqual([{ provider: 'discord', name: 'Asha' }])
  })
})

describe('the accounts migration', () => {
  it('turns every Discord player into an account the same Discord sign-in opens', async () => {
    const { db, sqlite, migrate } = sqliteDb(migrationFiles('0001_players.sql'))
    sqlite
      .prepare('INSERT INTO players (id, name, avatar_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(DISCORD_ASHA.id, 'Asha', 'https://cdn.discordapp.com/avatars/1/abc.png', 1, 2)
    migrate(migrationFiles().filter((file) => file > '0001_players.sql'))

    const account = sqlite.prepare('SELECT * FROM accounts').get() as { id: string }
    expect(account).toMatchObject({ name: 'Asha', created_at: 1, updated_at: 2 })
    expect(account.id).toMatch(ACCOUNT_ID)
    expect(sqlite.prepare('SELECT provider, user_id, account_id FROM identities').all()).toEqual([
      { provider: 'discord', user_id: DISCORD_ASHA.id, account_id: account.id },
    ])
    expect(sqlite.prepare("SELECT name FROM sqlite_master WHERE name = 'players'").get()).toBeUndefined()

    const { env, deps } = setup()
    const migrated = { ...env, DB: db }
    const session = sessionOf(await signIn('discord', migrated, deps))
    expect((await me(migrated, deps, session)).account?.id).toBe(account.id)
  })
})

describe('sessions', () => {
  const id = 'a'.repeat(32)

  it('last thirty days, only with the right secret, and only for an account id', async () => {
    const token = await signSession('secret', id, NOW)
    expect(await verifySession('secret', token, NOW + 1000)).toEqual({ accountId: id, issuedAt: NOW })
    expect(await verifySession('other secret', token, NOW)).toBeNull()
    expect(await verifySession('secret', token, NOW + 31 * 24 * 60 * 60 * 1000)).toBeNull()
    expect(await verifySession('secret', token.replace(id, 'b'.repeat(32)), NOW)).toBeNull()
    expect(await verifySession('secret', null, NOW)).toBeNull()
    // A session from before accounts names a Discord id: those players sign in once more.
    expect(await verifySession('secret', await signSession('secret', DISCORD_ASHA.id, NOW), NOW)).toBeNull()
  })
})

describe('avatarUrl', () => {
  it('uses the player’s avatar, or Discord’s default one', () => {
    expect(avatarUrl('80351110224678912', 'abc')).toBe(
      'https://cdn.discordapp.com/avatars/80351110224678912/abc.png?size=64',
    )
    expect(avatarUrl('80351110224678912', null)).toMatch(
      /^https:\/\/cdn\.discordapp\.com\/embed\/avatars\/[0-5]\.png$/,
    )
  })
})

describe('whenConfigured', () => {
  it('answers 503 until the database and the session secret are set', async () => {
    const response = await whenConfigured({ DISCORD_CLIENT_ID: 'client-1' }, () => new Response('ok'))
    expect(response.status).toBe(503)
    const ready = await whenConfigured(
      { DB: sqliteDb().db, SESSION_SECRET: 'secret' },
      () => new Response('ok'),
    )
    expect(await ready.text()).toBe('ok')
  })
})

describe('renewing a sign-in', () => {
  const DAY = 24 * 60 * 60 * 1000
  const ACCOUNT = 'b'.repeat(32)

  const askAfter = async (days: number) => {
    const { env, deps } = setup()
    const user = { id: '1', name: 'Asha', avatarUrl: null }
    await createAccount(env.DB, { id: ACCOUNT, provider: 'discord', user, now: NOW })
    const session = await signSession(env.SESSION_SECRET, ACCOUNT, NOW)
    const now = NOW + days * DAY
    const response = await currentAccount(asking('GET', session), env, { ...deps, now: () => now })
    const renewed = cookieValue(response, sessionCookie(PROFILE)) ?? null
    return { renewed: renewed && (await verifySession(env.SESSION_SECRET, renewed, now)), now }
  }

  it('starts the thirty days again on a visit after a week', async () => {
    const { renewed, now } = await askAfter(8)
    expect(renewed).toEqual({ accountId: ACCOUNT, issuedAt: now })
  })

  it('leaves a fresh sign-in alone, and never revives one that has ended', async () => {
    expect((await askAfter(1)).renewed).toBeNull()
    expect((await askAfter(31)).renewed).toBeNull()
  })
})

describe('signing in from a page that needs an account', () => {
  it('comes back to the step that goes on to that page', async () => {
    const { env, deps } = setup()
    const response = await start('discord', `profile=${PROFILE}&return=gate`, env, deps)
    const cookie = cookieValue(response, OAUTH_COOKIE) ?? ''
    const back = await finishSignIn(
      new Request(`${ORIGIN}/api/auth/discord/callback?error=access_denied&state=state-1`, {
        headers: { cookie: `${OAUTH_COOKIE}=${encodeURIComponent(cookie)}` },
      }),
      env,
      deps,
      'discord',
    )
    expect(resultOf(back)).toEqual({ path: '/signed-in', account: 'cancelled', with: 'discord' })
  })
})
