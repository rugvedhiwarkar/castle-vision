import {
  accountIdOf,
  createAccount,
  deleteAccount as forgetAccount,
  findAccount,
  linkIdentity,
  recordSignIn,
  unlinkIdentity as removeIdentity,
  type Account,
} from './accounts'
import {
  clearCookie,
  isSecure,
  OAUTH_COOKIE,
  PROFILE_ID,
  readCookie,
  sessionCookie,
  setCookie,
} from './cookies'
import type { Deps, Env } from './env'
import { codeChallenge, isProvider, type ProviderId } from './oauth'
import { availableProviders, providerFor } from './providers'
import { SESSION_DAYS, signSession, verifySession } from './session'

/**
 * Signing in, adding and removing ways to sign in, signing out and deleting the account: the handlers behind
 * `functions/api`. Which Castle Vision profile is asking comes from the `profile` query parameter (sign-in) or the
 * `X-Castle-Profile` header (everything else).
 */

/** Where the app's profile page shows how a sign-in went (`?account=<result>&with=<provider>`). */
const PROFILE_PAGE = '/profile'
const OAUTH_MINUTES = 10
const OAUTH_PATH = '/api/auth'
const SESSION_PATH = '/api'

/** Signing in opens an account (or makes one); linking adds the way in to the account already signed in. */
type Mode = 'sign-in' | 'link'

export type SignInResult =
  'signed-in' | 'linked' | 'taken' | 'cancelled' | 'expired' | 'failed' | 'unavailable'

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

const backToProfile = (result: SignInResult, provider: ProviderId, cookies: readonly string[] = []) =>
  redirect(`${PROFILE_PAGE}?${new URLSearchParams({ account: result, with: provider })}`, cookies)

const notFound = () => json({ error: 'Not found' }, { status: 404 })

const profileOf = (value: string | null | undefined): string | null =>
  value && PROFILE_ID.test(value) ? value : null

/** GET /api/auth/<provider>/start?profile=…[&link=1]: off to the provider, with a state to check on the way back. */
export async function startSignIn(
  request: Request,
  env: Env,
  deps: Deps,
  providerId: string,
): Promise<Response> {
  if (!isProvider(providerId)) return notFound()
  const provider = providerFor(providerId, env)
  if (!provider) return backToProfile('unavailable', providerId)
  const url = new URL(request.url)
  const profile = profileOf(url.searchParams.get('profile'))
  if (!profile) return json({ error: 'Which profile is signing in?' }, { status: 400 })
  const mode: Mode = url.searchParams.get('link') === '1' ? 'link' : 'sign-in'
  const state = deps.randomToken()
  // RFC 7636 asks for 43 to 128 characters; two tokens make 64.
  const verifier = deps.randomToken() + deps.randomToken()
  const cookie = setCookie(OAUTH_COOKIE, [state, profile, providerId, mode, verifier].join('.'), {
    maxAgeSeconds: OAUTH_MINUTES * 60,
    path: OAUTH_PATH,
    secure: isSecure(request),
  })
  const location = provider.authorizeUrl({
    origin: url.origin,
    state,
    codeChallenge: await codeChallenge(verifier),
  })
  return redirect(location, [cookie])
}

interface PendingSignIn {
  state: string
  profile: string
  provider: ProviderId
  mode: Mode
  verifier: string
}

function pendingSignIn(request: Request): PendingSignIn | null {
  const [state, profile, provider, mode, verifier, ...rest] = (readCookie(request, OAUTH_COOKIE) ?? '').split(
    '.',
  )
  if (
    !state ||
    !verifier ||
    rest.length > 0 ||
    !isProvider(provider) ||
    (mode !== 'sign-in' && mode !== 'link')
  )
    return null
  const validProfile = profileOf(profile)
  return validProfile ? { state, profile: validProfile, provider, mode, verifier } : null
}

/** GET /api/auth/<provider>/callback: back from the provider; signs the profile in, or links, and returns to the app. */
export async function finishSignIn(
  request: Request,
  env: Env,
  deps: Deps,
  providerId: string,
): Promise<Response> {
  if (!isProvider(providerId)) return notFound()
  const url = new URL(request.url)
  const secure = isSecure(request)
  const forgetState = clearCookie(OAUTH_COOKIE, OAUTH_PATH, secure)
  const finish = (result: SignInResult, cookies: readonly string[] = []) =>
    backToProfile(result, providerId, [forgetState, ...cookies])
  const provider = providerFor(providerId, env)
  if (!provider) return finish('unavailable')
  if (url.searchParams.has('error')) return finish('cancelled')
  const pending = pendingSignIn(request)
  const code = url.searchParams.get('code')
  if (!pending || pending.provider !== providerId || url.searchParams.get('state') !== pending.state || !code)
    return finish('expired')

  try {
    const user = await provider.signedInUser(deps.fetch, {
      origin: url.origin,
      code,
      codeVerifier: pending.verifier,
    })
    const now = deps.now()
    const linkedTo = await accountIdOf(env.DB, providerId, user.id)

    if (pending.mode === 'link') {
      const signedIn = await sessionAccount(request, env, deps, pending.profile)
      if (!signedIn) return finish('expired')
      if (linkedTo && linkedTo !== signedIn.id) return finish('taken')
      if (!linkedTo) await linkIdentity(env.DB, { accountId: signedIn.id, provider: providerId, user, now })
      return finish('linked')
    }

    const accountId = linkedTo ?? deps.newAccountId()
    if (linkedTo) await recordSignIn(env.DB, { accountId, provider: providerId, user, now })
    else await createAccount(env.DB, { id: accountId, provider: providerId, user, now })
    const session = setCookie(
      sessionCookie(pending.profile),
      await signSession(env.SESSION_SECRET, accountId, now),
      { maxAgeSeconds: SESSION_DAYS * 24 * 60 * 60, path: SESSION_PATH, secure },
    )
    return finish('signed-in', [session])
  } catch {
    return finish('failed')
  }
}

/** The account signed in on `profile`, if any. */
async function sessionAccount(
  request: Request,
  env: Env,
  deps: Deps,
  profile: string,
): Promise<Account | null> {
  const session = await verifySession(
    env.SESSION_SECRET,
    readCookie(request, sessionCookie(profile)),
    deps.now(),
  )
  return session ? findAccount(env.DB, session.accountId) : null
}

/** The asking profile and the account signed in on it, if any. */
async function askingAccount(
  request: Request,
  env: Env,
  deps: Deps,
): Promise<{ profile: string; account: Account } | null> {
  const profile = profileOf(request.headers.get('x-castle-profile'))
  if (!profile) return null
  const account = await sessionAccount(request, env, deps, profile)
  return account ? { profile, account } : null
}

/** GET /api/me: who is signed in on this profile, or null, and the ways to sign in this server offers. */
export async function currentAccount(request: Request, env: Env, deps: Deps): Promise<Response> {
  const signedIn = await askingAccount(request, env, deps)
  return json({ account: signedIn?.account ?? null, providers: availableProviders(env) })
}

/** POST /api/auth/unlink with `{ "provider": … }`: removes a way to sign in, while another remains. */
export async function unlinkIdentity(request: Request, env: Env, deps: Deps): Promise<Response> {
  const signedIn = await askingAccount(request, env, deps)
  if (!signedIn) return json({ error: 'Not signed in.' }, { status: 401 })
  const body: unknown = await request.json().catch(() => null)
  const provider = typeof body === 'object' && body !== null && 'provider' in body ? body.provider : null
  if (!isProvider(provider)) return json({ error: 'Which way to sign in?' }, { status: 400 })
  const result = await removeIdentity(env.DB, signedIn.account.id, provider)
  if (result === 'last')
    return json({ error: 'This is the only way to sign in to the account.' }, { status: 409 })
  if (result === 'missing') return json({ error: 'That way to sign in is not linked.' }, { status: 404 })
  return json({ account: await findAccount(env.DB, signedIn.account.id) })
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
  const signedIn = await askingAccount(request, env, deps)
  if (!signedIn) return json({ error: 'Not signed in.' }, { status: 401 })
  await forgetAccount(env.DB, signedIn.account.id)
  return json(
    { account: null },
    {
      headers: {
        'set-cookie': clearCookie(sessionCookie(signedIn.profile), SESSION_PATH, isSecure(request)),
      },
    },
  )
}
