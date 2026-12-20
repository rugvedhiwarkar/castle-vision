import { base64url } from './env'

/**
 * What every way to sign in shares (docs/plans/accounts-and-cloud-save.md, Part 1): each is one OAuth provider of the
 * same shape, telling where to send the player and who signed in once they come back. Tokens are used once, to read
 * who signed in, and never kept.
 */

export const PROVIDERS = ['discord', 'google', 'lichess'] as const
export type ProviderId = (typeof PROVIDERS)[number]

export const isProvider = (value: unknown): value is ProviderId =>
  typeof value === 'string' && (PROVIDERS as readonly string[]).includes(value)

/** Who signed in, as the provider tells it. */
export interface ProviderUser {
  /** The provider's own id for the player, stable for life. */
  id: string
  name: string
  /** Null where the provider has no pictures (Lichess). */
  avatarUrl: string | null
}

export interface SignInRequest {
  origin: string
  state: string
  /** The PKCE challenge, for providers that take one. */
  codeChallenge: string
}

export interface CodeExchange {
  origin: string
  code: string
  codeVerifier: string
}

export interface OAuthProvider {
  id: ProviderId
  authorizeUrl: (request: SignInRequest) => string
  signedInUser: (fetchImpl: typeof fetch, exchange: CodeExchange) => Promise<ProviderUser>
}

/** A provider refused the sign-in or did not say who signed in. */
export class SignInError extends Error {
  override name = 'SignInError'
}

export const redirectUri = (origin: string, provider: ProviderId): string =>
  `${origin}/api/auth/${provider}/callback`

/** The PKCE challenge for a verifier: SHA-256, base64url (RFC 7636, S256). */
export async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(digest))
}

/** Reads a provider's JSON answer; a refused or malformed one throws `SignInError`. */
export async function readJson<T>(
  response: Response,
  parse: (body: unknown) => { success: true; data: T } | { success: false },
  what: string,
): Promise<T> {
  const parsed = parse(await response.json().catch(() => null))
  if (!response.ok || !parsed.success) throw new SignInError(`${what} (${response.status}).`)
  return parsed.data
}
