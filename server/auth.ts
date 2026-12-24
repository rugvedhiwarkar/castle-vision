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
import { json } from './http'
import { codeChallenge, isProvider, type ProviderId } from './oauth'
import { availableProviders, providerFor } from './providers'
import { forgetSave } from './saveStore'
import { RENEW_AFTER_MS, SESSION_DAYS, signSession, verifySession, type Session } from './session'
import { forgetUnusedAccounts } from './retention'
import { addUsage, dayOf, linkSource } from './usage'

/**
 * Signing in, adding and removing ways to sign in, signing out and deleting the account: the handlers behind
 * `functions/api`. Which Castle Vision profile is asking comes from the `profile` query parameter (sign-in) or the
 * `X-Castle-Profile` header (everything else).
 */

/**
 * The app's pages a sign-in may come back to, where each shows how it went (`?account=<result>&with=<provider>`): the
 * Profile page's Account card, the welcome's "Already have an account?", or the step that goes on to a page that asked
 * for an account. A fixed list, so the address can never send
 * the player anywhere else.
 */
const RETURN_PAGES = { profile: '/profile', welcome: '/welcome', gate: '/signed-in' } as const
type ReturnPage = keyof typeof RETURN_PAGES

const returnPageOf = (value: string | null | undefined): ReturnPage | null =>
  value === 'profile' || value === 'welcome' || value === 'gate' ? value : null
const OAUTH_MINUTES = 10
const OAUTH_PATH = '/api/auth'
const SESSION_PATH = '/api'

/** Signing in opens an account (or makes one); linking adds the way in to the account already signed in. */
type Mode = 'sign-in' | 'link'

export type SignInResult =
  'signed-in' | 'linked' | 'taken' | 'has-one' | 'cancelled' | 'expired' | 'failed' | 'unavailable'

const redirect = (location: string, cookies: readonly string[] = []): Response => {
  const headers = new Headers({ location, 'cache-control': 'no-store' })
  for (const cookie of cookies) headers.append('set-cookie', cookie)
  return new Response(null, { status: 302, headers })
}

const backTo = (
  page: ReturnPage,
  result: SignInResult,
  provider: ProviderId,
  cookies: readonly string[] = [],
) => redirect(`${RETURN_PAGES[page]}?${new URLSearchParams({ account: result, with: provider })}`, cookies)

const notFound = () => json({ error: 'Not found' }, { status: 404 })

const sourceOf = (value: string | null | undefined): string | null => {
  const parsed = linkSource.safeParse(value)
  return parsed.success ? parsed.data : null
}

const profileOf = (value: string | null | undefined): string | null =>
  value && PROFILE_ID.test(value) ? value : null

/**
 * GET /api/auth/<provider>/start?profile=…[&link=1][&return=welcome|gate][&via=…]: off to the provider, with a state to
 * check on the way back, and the link the player first came by.
 */
export async function startSignIn(
  request: Request,
  env: Env,
  deps: Deps,
  providerId: string,
): Promise<Response> {
  if (!isProvider(providerId)) return notFound()
  const url = new URL(request.url)
  const page = returnPageOf(url.searchParams.get('return')) ?? 'profile'
  const provider = providerFor(providerId, env)
  if (!provider) return backTo(page, 'unavailable', providerId)
  const profile = profileOf(url.searchParams.get('profile'))
  if (!profile) return json({ error: 'Which profile is signing in?' }, { status: 400 })
  const mode: Mode = url.searchParams.get('link') === '1' ? 'link' : 'sign-in'
  const state = deps.randomToken()
  // RFC 7636 asks for 43 to 128 characters; two tokens make 64.
  const verifier = deps.randomToken() + deps.randomToken()
  const via = sourceOf(url.searchParams.get('via'))
  const pending = [state, profile, providerId, mode, verifier, page, ...(via ? [via] : [])]
  const cookie = setCookie(OAUTH_COOKIE, pending.join('.'), {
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
  page: ReturnPage
  /** The link the player first came by, if one of ours. */
  via: string | null
}

function pendingSignIn(request: Request): PendingSignIn | null {
  const [state, profile, provider, mode, verifier, page, via, ...rest] = (
    readCookie(request, OAUTH_COOKIE) ?? ''
  ).split('.')
  // A sign-in started before return pages were remembered has none, and came from the profile page.
  const returnPage = page === undefined ? 'profile' : returnPageOf(page)
  if (
    !state ||
    !verifier ||
    !returnPage ||
    rest.length > 0 ||
    (via !== undefined && sourceOf(via) === null) ||
    !isProvider(provider) ||
    (mode !== 'sign-in' && mode !== 'link')
  )
    return null
  const validProfile = profileOf(profile)
  return validProfile
    ? { state, profile: validProfile, provider, mode, verifier, page: returnPage, via: sourceOf(via) }
    : null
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
  const pending = pendingSignIn(request)
  const finish = (result: SignInResult, cookies: readonly string[] = []) =>
    backTo(pending?.page ?? 'profile', result, providerId, [forgetState, ...cookies])
  const provider = providerFor(providerId, env)
  if (!provider) return finish('unavailable')
  const code = url.searchParams.get('code')
  const genuine =
    pending !== null && pending.provider === providerId && url.searchParams.get('state') === pending.state
  if (url.searchParams.has('error')) {
    if (genuine && pending.mode === 'sign-in')
      await countSignIn(env, deps.now(), 'sign-in-failed', 'cancelled')
    return finish('cancelled')
  }
  if (!genuine || !code) return finish('expired')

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
      const linked =
        linkedTo !== null ||
        (await linkIdentity(env.DB, { accountId: signedIn.id, provider: providerId, user, now }))
      return finish(linked ? 'linked' : 'has-one')
    }

    const accountId = linkedTo ?? deps.newAccountId()
    if (linkedTo) await recordSignIn(env.DB, { accountId, provider: providerId, user, now })
    else await createAccount(env.DB, { id: accountId, provider: providerId, user, now })
    const session = await signedInCookie(request, env, { profile: pending.profile, accountId, now })
    if (!linkedTo) {
      await countSignIn(env, now, 'account-created', providerId)
      if (pending.via) await countSignIn(env, now, 'account-from', pending.via)
    }
    await afterSignIn(env, providerId, now)
    return finish('signed-in', [session])
  } catch {
    if (pending.mode === 'sign-in') await countSignIn(env, deps.now(), 'sign-in-failed', 'failed')
    return finish('failed')
  }
}

/** Adds one to the day's anonymous count of how sign-ins went; a failure to count never stops the sign-in. */
async function countSignIn(
  env: Env,
  now: number,
  event: 'signed-in' | 'account-created' | 'account-from' | 'sign-in-failed',
  detail: string,
): Promise<void> {
  await addUsage(env.DB, [{ day: dayOf(now), counts: [{ event, detail, count: 1 }] }]).catch(() => undefined)
}

/**
 * The server's own chores, done when someone signs in: the day's anonymous count of sign-ins by way in (Part 3 of the
 * plan) and the two-year rule. A failure in either never stops the sign-in.
 */
async function afterSignIn(env: Env, provider: ProviderId, now: number): Promise<void> {
  await Promise.allSettled([countSignIn(env, now, 'signed-in', provider), forgetUnusedAccounts(env, now)])
}

const sessionOf = (request: Request, env: Env, deps: Deps, profile: string): Promise<Session | null> =>
  verifySession(env.SESSION_SECRET, readCookie(request, sessionCookie(profile)), deps.now())

/** The cookie that keeps `profile` signed in to the account for {@link SESSION_DAYS} from now. */
const signedInCookie = async (
  request: Request,
  env: Env,
  { profile, accountId, now }: { profile: string; accountId: string; now: number },
): Promise<string> =>
  setCookie(sessionCookie(profile), await signSession(env.SESSION_SECRET, accountId, now), {
    maxAgeSeconds: SESSION_DAYS * 24 * 60 * 60,
    path: SESSION_PATH,
    secure: isSecure(request),
  })

/** The account signed in on `profile`, if any. */
async function sessionAccount(
  request: Request,
  env: Env,
  deps: Deps,
  profile: string,
): Promise<Account | null> {
  const session = await sessionOf(request, env, deps, profile)
  return session ? findAccount(env.DB, session.accountId) : null
}

/** The asking profile (the `X-Castle-Profile` header) and the account signed in on it, if any. */
export async function askingAccount(
  request: Request,
  env: Env,
  deps: Deps,
): Promise<{ profile: string; account: Account } | null> {
  const profile = profileOf(request.headers.get('x-castle-profile'))
  if (!profile) return null
  const account = await sessionAccount(request, env, deps, profile)
  return account ? { profile, account } : null
}

/**
 * GET /api/me: who is signed in on this profile, or null, and the ways to sign in this server offers. The app asks at
 * every opening, so this is where a sign-in is renewed: only {@link SESSION_DAYS} away ends it.
 */
export async function currentAccount(request: Request, env: Env, deps: Deps): Promise<Response> {
  const signedIn = await askingAccount(request, env, deps)
  const body = {
    account: signedIn?.account ?? null,
    providers: availableProviders(env),
    cloudSave: env.SAVES !== undefined,
  }
  if (!signedIn) return json(body)
  const { profile, account } = signedIn
  const now = deps.now()
  const session = await sessionOf(request, env, deps, profile)
  if (!session || now - session.issuedAt < RENEW_AFTER_MS) return json(body)
  return json(body, {
    headers: { 'set-cookie': await signedInCookie(request, env, { profile, accountId: account.id, now }) },
  })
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

/** DELETE /api/me: deletes everything the community keeps about the player, cloud save included, and signs out. */
export async function deleteAccount(request: Request, env: Env, deps: Deps): Promise<Response> {
  const signedIn = await askingAccount(request, env, deps)
  if (!signedIn) return json({ error: 'Not signed in.' }, { status: 401 })
  await forgetSave(env.DB, env.SAVES, signedIn.account.id)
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
