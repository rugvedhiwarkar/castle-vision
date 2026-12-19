import { z } from 'zod'

/**
 * The player's community account, signed in with Discord (docs/plans/community-and-coach.md,
 * Part 5). The server lives at `/api` on the online app; everything else in Castle Vision works
 * without it, so a missing server only means the community is unavailable here.
 */

const accountSchema = z.object({
  id: z.string().regex(/^\d+$/),
  name: z.string().min(1),
  avatarUrl: z.url(),
})

export type CommunityAccount = z.output<typeof accountSchema>

export type AccountState =
  | { phase: 'loading' }
  /** No community server answers here: a local copy, or offline. */
  | { phase: 'unavailable' }
  | { phase: 'signed-out' }
  | { phase: 'signed-in'; account: CommunityAccount }

const meSchema = z.object({ account: accountSchema.nullable() })

/** The account state from the server's answer to GET /api/me. */
export function accountStateOf(status: number, body: unknown): AccountState {
  if (status !== 200) return { phase: 'unavailable' }
  const parsed = meSchema.safeParse(body)
  if (!parsed.success) return { phase: 'unavailable' }
  return parsed.data.account ? { phase: 'signed-in', account: parsed.data.account } : { phase: 'signed-out' }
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

/** Where the browser goes to sign in with Discord; it comes back to the profile page. */
export const signInUrl = (profileId: string): string =>
  `/api/auth/discord/start?profile=${encodeURIComponent(profileId)}`

export async function signOutAccount(profileId: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  const response = await fetchImpl('/api/auth/sign-out', { method: 'POST', headers: headers(profileId) })
  if (!response.ok) throw new Error('Signing out did not work. Try again.')
}

/** Deletes everything the community keeps about the player, and signs out. */
export async function deleteCommunityAccount(
  profileId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const response = await fetchImpl('/api/me', { method: 'DELETE', headers: headers(profileId) })
  if (!response.ok) throw new Error('The account could not be deleted. Try again.')
}

/** What the profile page says after Discord sends the player back (`?community=…`). */
const SIGN_IN_RESULTS: Readonly<Record<string, string>> = {
  'signed-in': 'You are signed in with Discord.',
  cancelled: 'Sign-in was cancelled. Nothing was saved.',
  expired: 'That sign-in took too long or did not start here. Try again.',
  failed: 'Discord could not sign you in just now. Try again.',
}

/**
 * The sign-in result to show, if any: success only while signed in, and a failure only while
 * signed out, so the message never contradicts the account shown, after signing out included.
 */
export function signInMessage(result: string | null, state: AccountState): string | null {
  // Own keys only: the address is anyone's to write, and `?community=toString` must not match.
  if (result === null || !Object.hasOwn(SIGN_IN_RESULTS, result)) return null
  const message = SIGN_IN_RESULTS[result] ?? null
  const wanted = result === 'signed-in' ? 'signed-in' : 'signed-out'
  return state.phase === wanted ? message : null
}
