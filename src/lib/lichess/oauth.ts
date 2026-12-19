import { z } from 'zod'

/**
 * Lichess OAuth2 with PKCE, for apps without a backend: no client secret and no app
 * registration; `client_id` is any identifier. See https://lichess.org/api#tag/OAuth.
 */

export const LICHESS_HOST = 'https://lichess.org'

const base64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

/** A URL-safe random string of `bytes` random bytes, for PKCE verifiers and `state`. */
export function randomToken(
  bytes = 32,
  random: (array: Uint8Array<ArrayBuffer>) => void = (a) => crypto.getRandomValues(a),
): string {
  const array = new Uint8Array(bytes)
  random(array)
  return base64Url(array)
}

/** The S256 code challenge: BASE64URL(SHA-256(verifier)) (RFC 7636). */
export async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64Url(new Uint8Array(digest))
}

export interface AuthorizeRequest {
  clientId: string
  redirectUri: string
  challenge: string
  state: string
  /** Space-separated scopes; none are needed for public data such as the explorer. */
  scope?: string
}

export function authorizeUrl({
  clientId,
  redirectUri,
  challenge,
  state,
  scope = '',
}: AuthorizeRequest): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
  })
  if (scope) params.set('scope', scope)
  return `${LICHESS_HOST}/oauth?${params}`
}

export type CallbackResult =
  | { kind: 'code'; code: string; state: string }
  | { kind: 'error'; error: string; description: string }
  | { kind: 'none' }

/** Reads the query string Lichess redirects back with. */
export function parseCallback(params: URLSearchParams): CallbackResult {
  const error = params.get('error')
  if (error) return { kind: 'error', error, description: params.get('error_description') ?? '' }
  const code = params.get('code')
  const state = params.get('state')
  if (code && state) return { kind: 'code', code, state }
  return { kind: 'none' }
}

const tokenResponseSchema = z.object({
  token_type: z.string(),
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
})

export interface AccessToken {
  token: string
  /** Epoch milliseconds. */
  expiresAt: number
}

export class LichessAuthError extends Error {
  override name = 'LichessAuthError'
}

export interface TokenExchange {
  code: string
  verifier: string
  redirectUri: string
  clientId: string
}

export async function exchangeCode(
  { code, verifier, redirectUri, clientId }: TokenExchange,
  now: number,
  fetchImpl: typeof fetch = fetch,
): Promise<AccessToken> {
  const response = await fetchImpl(`${LICHESS_HOST}/api/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
      client_id: clientId,
    }),
  })
  if (!response.ok) throw new LichessAuthError(`Lichess refused the login (HTTP ${response.status})`)
  const data = tokenResponseSchema.parse(await response.json())
  return { token: data.access_token, expiresAt: now + data.expires_in * 1000 }
}

const accountSchema = z.object({ username: z.string().min(1) })

/** The account a token belongs to. */
export async function fetchUsername(token: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const response = await fetchImpl(`${LICHESS_HOST}/api/account`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new LichessAuthError(`Could not read the Lichess account (HTTP ${response.status})`)
  return accountSchema.parse(await response.json()).username
}

/** Revokes a token on Lichess; failures are ignored, as the token is forgotten locally anyway. */
export async function revokeToken(token: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  try {
    await fetchImpl(`${LICHESS_HOST}/api/token`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  } catch {
    // Offline: the token expires on its own.
  }
}
