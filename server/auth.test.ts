import { describe, expect, it } from 'vitest'
import { currentAccount, deleteAccount, finishSignIn, signOut, startSignIn } from './auth'
import { sessionCookie } from './cookies'
import { avatarUrl } from './discord'
import { whenConfigured, type Database, type Deps, type Env, type Statement } from './env'
import { signSession, verifySession } from './session'

const PROFILE = '0f8fad5b-d9cb-469f-a165-70867728950e'
const ORIGIN = 'https://castle-vision.pages.dev'
const NOW = 1_800_000_000_000

/** The players table in memory, answering the three statements the server sends. */
function memoryDb() {
  const rows = new Map<string, { id: string; name: string; avatar_url: string; created_at: number }>()
  const db: Database = {
    prepare: (query) => {
      let values: unknown[] = []
      const statement: Statement = {
        bind: (...bound) => {
          values = bound
          return statement
        },
        first: async <T>() => (rows.get(String(values[0])) ?? null) as T | null,
        run: async () => {
          if (query.startsWith('INSERT')) {
            const [id = '', name = '', avatar = ''] = values.map(String)
            // As the upsert does: a later sign-in keeps when the account was created.
            const created = rows.get(id)?.created_at ?? Number(values[3])
            rows.set(id, { id, name, avatar_url: avatar, created_at: created })
          } else if (query.startsWith('DELETE')) rows.delete(String(values[0]))
          return {}
        },
      }
      return statement
    },
  }
  return { db, rows }
}

const env = (db: Database): Env => ({
  DB: db,
  DISCORD_CLIENT_ID: 'client-1',
  DISCORD_CLIENT_SECRET: 'secret-1',
  SESSION_SECRET: 'a long random session secret',
})

/** Discord answering the token exchange and who signed in. */
const discord: typeof fetch = async (input) => {
  const url = String(input)
  if (url.endsWith('/oauth2/token')) return Response.json({ access_token: 'token-1', token_type: 'Bearer' })
  if (url.endsWith('/users/@me')) {
    return Response.json({ id: '80351110224678912', username: 'asha', global_name: 'Asha', avatar: 'abc' })
  }
  return new Response(null, { status: 404 })
}

const deps: Deps = { fetch: discord, now: () => NOW, randomToken: () => 'state-1' }

const cookiesOf = (response: Response): string[] => response.headers.getSetCookie()

describe('startSignIn', () => {
  it('sends the player to Discord asking only for identify, with a state remembered in a cookie', () => {
    const response = startSignIn(
      new Request(`${ORIGIN}/api/auth/discord/start?profile=${PROFILE}`),
      env(memoryDb().db),
      deps,
    )
    expect(response.status).toBe(302)
    const location = new URL(response.headers.get('location') ?? '')
    expect(location.origin + location.pathname).toBe('https://discord.com/oauth2/authorize')
    expect(Object.fromEntries(location.searchParams)).toMatchObject({
      client_id: 'client-1',
      scope: 'identify',
      state: 'state-1',
      redirect_uri: `${ORIGIN}/api/auth/discord/callback`,
    })
    expect(cookiesOf(response)[0]).toMatch(
      /^cv_oauth=state-1\.0f8fad5b[^;]*; Path=\/api\/auth; Max-Age=600; HttpOnly; SameSite=Lax; Secure$/,
    )
  })

  it("signs in a device's first profile, whose id is `default`", async () => {
    const start = startSignIn(
      new Request(`${ORIGIN}/api/auth/discord/start?profile=default`),
      env(memoryDb().db),
      deps,
    )
    expect(start.status).toBe(302)
    const finish = await finishSignIn(
      callback('code=c1&state=state-1', 'state-1.default'),
      env(memoryDb().db),
      deps,
    )
    expect(finish.headers.get('location')).toBe('/profile?community=signed-in')
    expect(cookiesOf(finish).some((cookie) => cookie.startsWith(`${sessionCookie('default')}=`))).toBe(true)
  })

  it('refuses a request without a profile', () => {
    expect(
      startSignIn(new Request(`${ORIGIN}/api/auth/discord/start?profile=nope`), env(memoryDb().db), deps)
        .status,
    ).toBe(400)
  })
})

const callback = (query: string, state = `state-1.${PROFILE}`) =>
  new Request(`${ORIGIN}/api/auth/discord/callback?${query}`, { headers: { cookie: `cv_oauth=${state}` } })

describe('finishSignIn', () => {
  it('saves the player and signs the profile in', async () => {
    const { db, rows } = memoryDb()
    const response = await finishSignIn(callback('code=c1&state=state-1'), env(db), deps)
    expect(response.headers.get('location')).toBe('/profile?community=signed-in')
    expect(rows.get('80351110224678912')).toEqual({
      id: '80351110224678912',
      name: 'Asha',
      avatar_url: avatarUrl('80351110224678912', 'abc'),
      created_at: NOW,
    })
    const session = cookiesOf(response).find((cookie) => cookie.startsWith(sessionCookie(PROFILE)))
    expect(session).toContain('HttpOnly')
    expect(cookiesOf(response).some((cookie) => cookie.startsWith('cv_oauth=;'))).toBe(true)
  })

  it('refuses a state that does not match, and a cancelled sign-in', async () => {
    const { db, rows } = memoryDb()
    expect(
      (await finishSignIn(callback('code=c1&state=forged'), env(db), deps)).headers.get('location'),
    ).toBe('/profile?community=expired')
    expect(
      (await finishSignIn(callback('error=access_denied&state=state-1'), env(db), deps)).headers.get(
        'location',
      ),
    ).toBe('/profile?community=cancelled')
    expect(rows.size).toBe(0)
  })

  it('reports Discord refusing the code', async () => {
    const refusing: Deps = {
      ...deps,
      fetch: async () => Response.json({ error: 'invalid_grant' }, { status: 400 }),
    }
    const response = await finishSignIn(callback('code=c1&state=state-1'), env(memoryDb().db), refusing)
    expect(response.headers.get('location')).toBe('/profile?community=failed')
  })
})

/** A request from `profile`, carrying the first profile's session cookie when given a token. */
const asking = async (method = 'GET', token?: string, profile = PROFILE) =>
  new Request(`${ORIGIN}/api/me`, {
    method,
    headers: {
      'x-castle-profile': profile,
      ...(token === undefined ? {} : { cookie: `${sessionCookie(PROFILE)}=${encodeURIComponent(token)}` }),
    },
  })

describe('the account', () => {
  it('answers who is signed in on the profile, and nobody without a valid session', async () => {
    const { db } = memoryDb()
    await finishSignIn(callback('code=c1&state=state-1'), env(db), deps)
    const token = await signSession(env(db).SESSION_SECRET, '80351110224678912', NOW)
    expect(await (await currentAccount(await asking('GET', token), env(db), deps)).json()).toEqual({
      account: { id: '80351110224678912', name: 'Asha', avatarUrl: avatarUrl('80351110224678912', 'abc') },
    })
    expect(await (await currentAccount(await asking('GET', `${token}x`), env(db), deps)).json()).toEqual({
      account: null,
    })
    const other = '9b2c1f0e-1111-4222-8333-444455556666'
    expect(await (await currentAccount(await asking('GET', token, other), env(db), deps)).json()).toEqual({
      account: null,
    })
  })

  it('signs out by forgetting the session cookie', async () => {
    const response = signOut(await asking('POST'))
    expect(cookiesOf(response)[0]).toMatch(new RegExp(`^${sessionCookie(PROFILE)}=; Path=/api; Max-Age=0`))
  })

  it('deletes the player and signs out', async () => {
    const { db, rows } = memoryDb()
    await finishSignIn(callback('code=c1&state=state-1'), env(db), deps)
    const token = await signSession(env(db).SESSION_SECRET, '80351110224678912', NOW)
    expect((await deleteAccount(await asking('DELETE', token), env(db), deps)).status).toBe(200)
    expect(rows.size).toBe(0)
    expect((await deleteAccount(await asking('DELETE', token), env(db), deps)).status).toBe(401)
  })

  it('keeps a deleted account’s old sessions refused after the player signs in again', async () => {
    const { db } = memoryDb()
    await finishSignIn(callback('code=c1&state=state-1'), env(db), deps)
    const old = await signSession(env(db).SESSION_SECRET, '80351110224678912', NOW)
    await deleteAccount(await asking('DELETE', old), env(db), deps)
    const later: Deps = { ...deps, now: () => NOW + 60_000 }
    await finishSignIn(callback('code=c2&state=state-1'), env(db), later)
    expect(await (await currentAccount(await asking('GET', old), env(db), later)).json()).toEqual({
      account: null,
    })
    const fresh = await signSession(env(db).SESSION_SECRET, '80351110224678912', NOW + 60_000)
    expect(await (await currentAccount(await asking('GET', fresh), env(db), later)).json()).toMatchObject({
      account: { id: '80351110224678912' },
    })
  })
})

describe('sessions', () => {
  it('last thirty days, and only with the right secret', async () => {
    const token = await signSession('secret', '42', NOW)
    expect(await verifySession('secret', token, NOW + 1000)).toEqual({ userId: '42', issuedAt: NOW })
    expect(await verifySession('other secret', token, NOW)).toBeNull()
    expect(await verifySession('secret', token, NOW + 31 * 24 * 60 * 60 * 1000)).toBeNull()
    expect(await verifySession('secret', token.replace('42.', '43.'), NOW)).toBeNull()
    expect(await verifySession('secret', null, NOW)).toBeNull()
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
  it('answers 503 until the database and every secret are set', async () => {
    const response = await whenConfigured({ DISCORD_CLIENT_ID: 'client-1' }, () => new Response('ok'))
    expect(response.status).toBe(503)
    const ready = await whenConfigured(env(memoryDb().db), () => new Response('ok'))
    expect(await ready.text()).toBe('ok')
  })
})
