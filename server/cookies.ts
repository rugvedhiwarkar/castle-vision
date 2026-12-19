/** Reading and writing the server's cookies: HTTP-only, so no script on the page can read them. */

/**
 * A Castle Vision profile id: `default` for a device's first profile (`DEFAULT_PROFILE_ID` in the app), a UUID made on
 * the device for every other one.
 */
export const PROFILE_ID = /^(?:default|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/

/** Each profile has its own session, so two profiles on one device can sign in as different players. */
export const sessionCookie = (profileId: string): string => `cv_session_${profileId}`
export const OAUTH_COOKIE = 'cv_oauth'

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=')
    if (key === name) return decodeURIComponent(value.join('='))
  }
  return null
}

interface CookieOptions {
  maxAgeSeconds: number
  path: string
  /** Off only for plain-HTTP local testing, where browsers refuse Secure cookies outside localhost. */
  secure: boolean
}

export function setCookie(
  name: string,
  value: string,
  { maxAgeSeconds, path, secure }: CookieOptions,
): string {
  return [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${path}`,
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
    'SameSite=Lax',
    ...(secure ? ['Secure'] : []),
  ].join('; ')
}

export const clearCookie = (name: string, path: string, secure: boolean): string =>
  setCookie(name, '', { maxAgeSeconds: 0, path, secure })

/** Secure cookies everywhere but plain HTTP; browsers treat localhost as secure anyway. */
export const isSecure = (request: Request): boolean => new URL(request.url).protocol === 'https:'
