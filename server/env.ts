/**
 * The community server (docs/plans/community-and-coach.md, Part 5): Cloudflare Pages Functions under
 * `functions/api`, on the same address as the app, so the beta's invite-only gate covers it and its
 * cookies need no cross-site setup. The logic lives here, free of Cloudflare's types, and is tested
 * with fakes; `functions/` only hands requests to it.
 */

/** The slice of Cloudflare D1 the server uses. */
export interface Database {
  prepare: (query: string) => Statement
}

export interface Statement {
  bind: (...values: unknown[]) => Statement
  first: <T = Record<string, unknown>>() => Promise<T | null>
  run: () => Promise<unknown>
}

/** What Cloudflare passes in: the database binding and the secrets set with Wrangler. */
export interface Env {
  DB: Database
  DISCORD_CLIENT_ID: string
  DISCORD_CLIENT_SECRET: string
  /** Signs session cookies; a long random string, never in Git. */
  SESSION_SECRET: string
}

/** What a handler needs besides the request, injectable for tests. */
export interface Deps {
  fetch: typeof fetch
  now: () => number
  /** Random bytes as base64url, for OAuth states. */
  randomToken: () => string
}

export const defaultDeps = (): Deps => ({
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  randomToken: () => base64url(crypto.getRandomValues(new Uint8Array(24))),
})

export function base64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

/** The slice of a Pages Functions context the handlers use; nothing is set until the owner sets it up. */
export interface PagesContext {
  request: Request
  env: Partial<Env>
}

/** The environment once the database and every secret are set; null before (docs/plans/community-and-coach.md). */
export function configured(env: Partial<Env>): Env | null {
  const { DB, DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, SESSION_SECRET } = env
  return DB && DISCORD_CLIENT_ID && DISCORD_CLIENT_SECRET && SESSION_SECRET
    ? { DB, DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, SESSION_SECRET }
    : null
}

/** Runs `handler` once the server is set up; until then the app sees the community as unavailable. */
export async function whenConfigured(
  env: Partial<Env>,
  handler: (ready: Env) => Response | Promise<Response>,
): Promise<Response> {
  const ready = configured(env)
  if (ready) return handler(ready)
  return new Response(JSON.stringify({ error: 'The community is not set up on this server yet.' }), {
    status: 503,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}
