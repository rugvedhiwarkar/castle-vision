import {
  clearCookie,
  isSecure,
  OAUTH_COOKIE,
  PROFILE_ID,
  readCookie,
  sessionCookie,
  setCookie,
} from './cookies'
import { authorizeUrl, signedInUser } from './discord'
import type { Deps, Env } from './env'
import { deletePlayer, findPlayer, savePlayer, type Player } from './players'
import { SESSION_DAYS, signSession, verifySession } from './session'

/**
 * Signing in with Discord, signing out and deleting the account: the handlers behind
 * `functions/api`. Which Castle Vision profile is asking comes from the `profile` query parameter
 * (sign-in) or the `X-Castle-Profile` header (everything else).
 */

/** Where the app's profile page shows how a sign-in went. */
const PROFILE_PAGE = '/profile'
const OAUTH_MINUTES = 10
const SESSION_PATH = '/api'

const json = (body: unknown, init: ResponseInit = {}): Response =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...init.headers },
  })

const redirect = (location: string, cookies: readonly string[] = []): Response => {
  const headers = new Headers({ location, 'cache-control': 'no-store' })
  for (const cookie of cookies) headers.append('set-cookie', cookie)
  return new Response(null, { status: 302, headers })
}

const profileOf = (value: string | null): string | null => (value && PROFILE_ID.test(value) ? value : null)

/** GET /api/auth/discord/start?profile=…: off to Discord, with a state to check on the way back. */
export function startSignIn(request: Request, env: Env, deps: Deps): Response {
  const url = new URL(request.url)
  const profile = profileOf(url.searchParams.get('profile'))
  if (!profile) return json({ error: 'Which profile is signing in?' }, { status: 400 })
  const state = deps.randomToken()
  const cookie = setCookie(OAUTH_COOKIE, `${state}.${profile}`, {
    maxAgeSeconds: OAUTH_MINUTES * 60,
    path: '/api/auth',
    secure: isSecure(request),
  })
  return redirect(authorizeUrl(env.DISCORD_CLIENT_ID, url.origin, state), [cookie])
}

/** GET /api/auth/discord/callback: back from Discord; signs the profile in and returns to the app. */
export async function finishSignIn(request: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(request.url)
  const secure = isSecure(request)
  const forgetState = clearCookie(OAUTH_COOKIE, '/api/auth', secure)
  const failed = (reason: string) => redirect(`${PROFILE_PAGE}?community=${reason}`, [forgetState])
  const [state, profile, ...rest] = (readCookie(request, OAUTH_COOKIE) ?? '').split('.')
  const code = url.searchParams.get('code')
  if (url.searchParams.has('error')) return failed('cancelled')
  if (
    !state ||
    !profileOf(profile ?? null) ||
    rest.length > 0 ||
    url.searchParams.get('state') !== state ||
    !code
  ) {
    return failed('expired')
  }
  try {
    const user = await signedInUser(deps.fetch, {
      clientId: env.DISCORD_CLIENT_ID,
      clientSecret: env.DISCORD_CLIENT_SECRET,
      origin: url.origin,
      code,
    })
    const now = deps.now()
    await savePlayer(env.DB, user, now)
    const session = setCookie(
      sessionCookie(profile as string),
      await signSession(env.SESSION_SECRET, user.id, now),
      {
        maxAgeSeconds: SESSION_DAYS * 24 * 60 * 60,
        path: SESSION_PATH,
        secure,
      },
    )
    return redirect(`${PROFILE_PAGE}?community=signed-in`, [forgetState, session])
  } catch {
    return failed('failed')
  }
}

/** The player signed in on the asking profile, if any. */
async function playerOf(
  request: Request,
  env: Env,
  deps: Deps,
): Promise<{ profile: string; player: Player } | null> {
  const profile = profileOf(request.headers.get('x-castle-profile'))
  if (!profile) return null
  const session = await verifySession(
    env.SESSION_SECRET,
    readCookie(request, sessionCookie(profile)),
    deps.now(),
  )
  const stored = session ? await findPlayer(env.DB, session.userId) : null
  // A session signed before the account row was made belongs to an account deleted since.
  return session && stored && session.issuedAt >= stored.createdAt ? { profile, player: stored.player } : null
}

/** GET /api/me: who is signed in on this profile, or null. */
export async function currentAccount(request: Request, env: Env, deps: Deps): Promise<Response> {
  const signedIn = await playerOf(request, env, deps)
  return json({ account: signedIn?.player ?? null })
}

/** POST /api/auth/sign-out: forgets this profile's session; the account stays. */
export function signOut(request: Request): Response {
  const profile = profileOf(request.headers.get('x-castle-profile'))
  if (!profile) return json({ error: 'Which profile is signing out?' }, { status: 400 })
  return json(
    { account: null },
    { headers: { 'set-cookie': clearCookie(sessionCookie(profile), SESSION_PATH, isSecure(request)) } },
  )
}

/** DELETE /api/me: deletes everything the community keeps about the player, and signs out. */
export async function deleteAccount(request: Request, env: Env, deps: Deps): Promise<Response> {
  const signedIn = await playerOf(request, env, deps)
  if (!signedIn) return json({ error: 'Not signed in.' }, { status: 401 })
  await deletePlayer(env.DB, signedIn.player.id)
  return json(
    { account: null },
    {
      headers: {
        'set-cookie': clearCookie(sessionCookie(signedIn.profile), SESSION_PATH, isSecure(request)),
      },
    },
  )
}
