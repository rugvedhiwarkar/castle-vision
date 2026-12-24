import { z } from 'zod'

/**
 * The player's Castle Vision account (docs/plans/accounts-and-cloud-save.md, Part 1): one account with several ways
 * in, Discord, Google and Lichess. The server lives at `/api` on the online app; everything else in Castle Vision
 * works without it, so a missing server only means accounts are unavailable here.
 */

export const PROVIDERS = ['discord', 'google', 'lichess'] as const
export type Provider = (typeof PROVIDERS)[number]

export const PROVIDER_NAMES: Readonly<Record<Provider, string>> = {
  discord: 'Discord',
  google: 'Google',
  lichess: 'Lichess',
}

const providerSchema = z.enum(PROVIDERS)

const accountSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{32}$/),
  name: z.string().min(1),
  /** Null where the player last signed in with a way that has no pictures (Lichess). */
  avatarUrl: z.url().nullable(),
  identities: z.array(z.object({ provider: providerSchema, name: z.string() })).min(1),
})

export type Account = z.output<typeof accountSchema>

export type AccountState =
  | { phase: 'loading' }
  /** No account server answers here: a local copy, or offline. */
  | { phase: 'unavailable' }
  | { phase: 'signed-out'; providers: Provider[] }
  /** `cloudSave`: whether this server keeps saves (docs/plans/accounts-and-cloud-save.md, Part 2). */
  | { phase: 'signed-in'; account: Account; providers: Provider[]; cloudSave: boolean }

/** Ways to sign in a newer server offers are left out, not mistaken for a broken answer. */
const providersSchema = z
  .array(z.string())
  .transform((ids) => ids.filter((id) => providerSchema.safeParse(id).success) as Provider[])

const meSchema = z.object({
  account: accountSchema.nullable(),
  providers: providersSchema,
  cloudSave: z.boolean().catch(false),
})

/** The account state from the server's answer to GET /api/me. */
export function accountStateOf(status: number, body: unknown): AccountState {
  if (status !== 200) return { phase: 'unavailable' }
  const parsed = meSchema.safeParse(body)
  if (!parsed.success) return { phase: 'unavailable' }
  const { account, providers, cloudSave } = parsed.data
  return account ? { phase: 'signed-in', account, providers, cloudSave } : { phase: 'signed-out', providers }
}

/** Every request names the profile asking: each profile on a device signs in on its own. */
const headers = (profileId: string) => ({ 'x-castle-profile': profileId })

export async function fetchAccount(
  profileId: string,
  { fetch: fetchImpl = fetch, signal }: { fetch?: typeof fetch; signal?: AbortSignal } = {},
): Promise<AccountState> {
  try {
    const response = await fetchImpl('/api/me', { headers: headers(profileId), signal })
    // Without a server, the app's own page answers instead: not JSON, so unavailable.
    const body: unknown = await response.json().catch(() => null)
    return accountStateOf(response.status, body)
  } catch (error) {
    if (signal?.aborted) throw error
    return { phase: 'unavailable' }
  }
}

/**
 * Where the browser goes to sign in with `provider`, or to add it as another way into the signed-in account; it comes
 * back to the profile page, to the welcome when it started there, or by way of `/signed-in` to a page that needs an
 * account. `via` is the link the player first came by, for the server to count an account made from it.
 */
export function signInUrl(
  provider: Provider,
  profileId: string,
  {
    link = false,
    from = 'profile',
    via = null,
  }: { link?: boolean; from?: 'profile' | 'welcome' | 'gate'; via?: string | null } = {},
): string {
  const query = new URLSearchParams({
    profile: profileId,
    ...(link ? { link: '1' } : {}),
    ...(from === 'profile' ? {} : { return: from }),
    ...(via === null ? {} : { via }),
  })
  return `/api/auth/${provider}/start?${query}`
}

/** Removes a way to sign in, returning the account as it is now; the last way in cannot be removed. */
export async function removeSignInMethod(
  profileId: string,
  provider: Provider,
  fetchImpl: typeof fetch = fetch,
): Promise<Account> {
  const response = await fetchImpl('/api/auth/unlink', {
    method: 'POST',
    headers: { ...headers(profileId), 'content-type': 'application/json' },
    body: JSON.stringify({ provider }),
  })
  const parsed = z.object({ account: accountSchema }).safeParse(await response.json().catch(() => null))
  if (!response.ok || !parsed.success)
    throw new Error(`${PROVIDER_NAMES[provider]} could not be removed. Try again.`)
  return parsed.data.account
}

export async function signOutAccount(profileId: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  const response = await fetchImpl('/api/auth/sign-out', { method: 'POST', headers: headers(profileId) })
  if (!response.ok) throw new Error('Signing out did not work. Try again.')
}

/** Deletes everything the community keeps about the player, and signs out. */
export async function deleteAccount(profileId: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  const response = await fetchImpl('/api/me', { method: 'DELETE', headers: headers(profileId) })
  if (!response.ok) throw new Error('The account could not be deleted. Try again.')
}

/** How a sign-in went, as the server reports it on the way back (`?account=<result>&with=<provider>`). */
const SIGN_IN_RESULTS = {
  'signed-in': { when: 'signed-in', say: (name: string) => `You are signed in with ${name}.` },
  linked: { when: 'signed-in', say: (name: string) => `${name} is now another way to sign in.` },
  taken: {
    when: 'signed-in',
    say: (name: string) =>
      `That ${name} account already signs in to another Castle Vision account, so it was not added. Sign out and sign in with it to use that account.`,
  },
  'has-one': {
    when: 'signed-in',
    say: (name: string) =>
      `You already sign in with a ${name} account, so this one was not added. Remove the first one to use another.`,
  },
  cancelled: { when: 'signed-out', say: () => 'Sign-in was cancelled. Nothing was saved.' },
  expired: { when: 'any', say: () => 'That sign-in took too long or did not start here. Try again.' },
  failed: { when: 'any', say: (name: string) => `${name} could not sign you in just now. Try again.` },
  unavailable: { when: 'any', say: (name: string) => `Signing in with ${name} is not available yet.` },
} as const satisfies Record<
  string,
  { when: 'signed-in' | 'signed-out' | 'any'; say: (name: string) => string }
>

/**
 * The sign-in result to show, if any. Success only while signed in, and a plain failure only while signed out, so the
 * message never contradicts the account shown, after signing out included.
 */
export function signInMessage(
  result: string | null,
  provider: string | null,
  state: AccountState,
): string | null {
  // Own keys only: the address is anyone's to write, and `?account=toString` must not match.
  if (result === null || !Object.hasOwn(SIGN_IN_RESULTS, result)) return null
  const parsedProvider = providerSchema.safeParse(provider)
  if (!parsedProvider.success) return null
  const { when, say } = SIGN_IN_RESULTS[result as keyof typeof SIGN_IN_RESULTS]
  const shown =
    when === 'any' ? state.phase === 'signed-in' || state.phase === 'signed-out' : state.phase === when
  return shown ? say(PROVIDER_NAMES[parsedProvider.data]) : null
}

/** "Discord, Google or Lichess": the ways in, as a sentence says them. */
export function providerList(providers: readonly Provider[]): string {
  const names = providers.map((provider) => PROVIDER_NAMES[provider])
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`
}

/** What the top bar's profile menu says about the account; null while it is unknown or there are no accounts here. */
export type AccountMenu =
  /** Signing in is an entry of its own. */
  | { signedIn: false; ways: string }
  /** The account is on the Profile page, so that entry names it instead of a second one leading there. */
  | { signedIn: true; name: string }

export function accountMenu(state: AccountState): AccountMenu | null {
  switch (state.phase) {
    case 'signed-in':
      return { signedIn: true, name: state.account.name }
    case 'signed-out':
      return state.providers.length > 0 ? { signedIn: false, ways: providerList(state.providers) } : null
    default:
      return null
  }
}
