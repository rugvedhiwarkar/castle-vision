import {
  authorizeUrl,
  codeChallenge,
  exchangeCode,
  fetchUsername,
  parseCallback,
  randomToken,
  revokeToken,
} from '@/lib/lichess/oauth'
import type { PersistentStore } from '@/lib/storage/persistentStore'
import { lichessAuthStore, pendingLoginStore, type LichessAuth, type PendingLogin } from './persistence'

export const CLIENT_ID = 'castle-vision'
export const CALLBACK_PATH = '/lichess/callback'

export const redirectUri = (): string =>
  `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${CALLBACK_PATH}`

export const isConnected = (auth: LichessAuth | null, now: number): auth is LichessAuth =>
  auth !== null && auth.expiresAt > now

/** Sends the player to Lichess to approve the connection; they come back to `returnTo`. */
export async function startLogin(returnTo: string): Promise<void> {
  const verifier = randomToken()
  const state = randomToken(16)
  pendingLoginStore.set({ verifier, state, returnTo })
  window.location.assign(
    authorizeUrl({
      clientId: CLIENT_ID,
      redirectUri: redirectUri(),
      challenge: await codeChallenge(verifier),
      state,
    }),
  )
}

export async function logout(): Promise<void> {
  const auth = lichessAuthStore.get()
  lichessAuthStore.set(null)
  if (auth) await revokeToken(auth.token)
}

export type LoginOutcome = { ok: true; returnTo: string } | { ok: false; message: string; returnTo: string }

export interface LoginDeps {
  pending: PersistentStore<PendingLogin | null>
  auth: PersistentStore<LichessAuth | null>
  redirectUri: string
  now: () => number
  fetchImpl: typeof fetch
}

/** Completes a login from the callback's query string. */
export async function completeLogin(params: URLSearchParams, deps: LoginDeps): Promise<LoginOutcome> {
  const pending = deps.pending.get()
  deps.pending.reset()
  const returnTo = pending?.returnTo ?? '/'
  const callback = parseCallback(params)

  if (callback.kind === 'error') {
    const message =
      callback.error === 'access_denied'
        ? 'You cancelled the connection on Lichess. Nothing was changed.'
        : `Lichess could not connect: ${callback.description || callback.error}.`
    return { ok: false, message, returnTo }
  }
  if (callback.kind === 'none' || !pending || callback.state !== pending.state) {
    return { ok: false, message: 'This login link is out of date. Please try connecting again.', returnTo }
  }
  try {
    const { token, expiresAt } = await exchangeCode(
      { code: callback.code, verifier: pending.verifier, redirectUri: deps.redirectUri, clientId: CLIENT_ID },
      deps.now(),
      deps.fetchImpl,
    )
    const username = await fetchUsername(token, deps.fetchImpl)
    deps.auth.set({ token, expiresAt, username })
    return { ok: true, returnTo }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error), returnTo }
  }
}

const completions = new Map<string, Promise<LoginOutcome>>()

/**
 * {@link completeLogin} once per callback URL: an authorization code can be exchanged only
 * once, and React may render the callback page more than once.
 */
export function completeLoginOnce(search: string): Promise<LoginOutcome> {
  let completion = completions.get(search)
  if (!completion) {
    completion = completeLogin(new URLSearchParams(search), {
      pending: pendingLoginStore,
      auth: lichessAuthStore,
      redirectUri: redirectUri(),
      now: Date.now,
      fetchImpl: fetch,
    })
    completions.set(search, completion)
  }
  return completion
}
