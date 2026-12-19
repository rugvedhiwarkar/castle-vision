import { base64url } from './env'

/**
 * A signed session: the Discord user id and when it was issued, with an HMAC over both, so the
 * server keeps no session table. A deleted account fails at the database lookup, not here: its
 * sessions stay refused after a new sign-in, being older than the new account row.
 */

/** How long a sign-in lasts. */
export const SESSION_DAYS = 30
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000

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

export async function signSession(secret: string, userId: string, issuedAt: number): Promise<string> {
  const payload = `${userId}.${issuedAt}`
  return `${payload}.${await hmac(secret, payload)}`
}

export interface Session {
  userId: string
  /** When the session was signed, so one from before the account was last created can be refused. */
  issuedAt: number
}

/** A valid, unexpired session; null otherwise. */
export async function verifySession(
  secret: string,
  token: string | null,
  now: number,
): Promise<Session | null> {
  const [userId, issued, signature, ...rest] = token?.split('.') ?? []
  if (!userId || !issued || !signature || rest.length > 0 || !/^\d+$/.test(userId)) return null
  const issuedAt = Number(issued)
  if (!Number.isSafeInteger(issuedAt) || issuedAt > now || now - issuedAt > SESSION_MS) return null
  return equal(signature, await hmac(secret, `${userId}.${issued}`)) ? { userId, issuedAt } : null
}
