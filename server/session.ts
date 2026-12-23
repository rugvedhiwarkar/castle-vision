import { ACCOUNT_ID } from './accounts'
import { base64url } from './env'

/**
 * A signed session: the account id and when it was issued, with an HMAC over both, so the server keeps no session
 * table. A deleted account fails at the database lookup, not here; its id is random, so no later account takes it.
 * Sessions from before accounts (a Discord id in place of the account id) no longer parse, so those players sign in
 * once more.
 */

/** How long a sign-in lasts without a visit. */
export const SESSION_DAYS = 30
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000

/** A visit renews a sign-in older than this; renewing at every one would only send more cookies. */
export const RENEW_AFTER_MS = 7 * 24 * 60 * 60 * 1000

const encoder = new TextEncoder()

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return base64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(data))))
}

/** Compares in time that does not depend on where the strings differ. */
function equal(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let difference = 0
  for (let i = 0; i < a.length; i += 1) difference |= (a.codePointAt(i) ?? 0) ^ (b.codePointAt(i) ?? 0)
  return difference === 0
}

export async function signSession(secret: string, accountId: string, issuedAt: number): Promise<string> {
  const payload = `${accountId}.${issuedAt}`
  return `${payload}.${await hmac(secret, payload)}`
}

export interface Session {
  accountId: string
  issuedAt: number
}

/** A valid, unexpired session; null otherwise. */
export async function verifySession(
  secret: string,
  token: string | null,
  now: number,
): Promise<Session | null> {
  const [accountId, issued, signature, ...rest] = token?.split('.') ?? []
  if (!accountId || !issued || !signature || rest.length > 0 || !ACCOUNT_ID.test(accountId)) return null
  const issuedAt = Number(issued)
  if (!Number.isSafeInteger(issuedAt) || issuedAt > now || now - issuedAt > SESSION_MS) return null
  return equal(signature, await hmac(secret, `${accountId}.${issued}`)) ? { accountId, issuedAt } : null
}
