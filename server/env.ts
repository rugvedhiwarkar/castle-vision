/**
 * The community server (docs/plans/community-and-coach.md, Part 5, and accounts-and-cloud-save.md): Cloudflare Pages
 * Functions under `functions/api`, on the same address as the app, so its cookies need no cross-site setup. The logic
 * lives here, free of Cloudflare's types, and is tested against SQLite; `functions/` only hands requests to it.
 */

/** The slice of Cloudflare D1 the server uses. */
export interface Database {
  prepare: (query: string) => Statement
  /** Runs the statements in one transaction, all of them or none, and answers with each one's rows. */
  batch: (statements: Statement[]) => Promise<{ results: unknown[] }[]>
}

export interface Statement {
  bind: (...values: unknown[]) => Statement
  first: <T = Record<string, unknown>>() => Promise<T | null>
  all: <T = Record<string, unknown>>() => Promise<{ results: T[] }>
  run: () => Promise<unknown>
}

/** The slice of a Cloudflare R2 bucket the server uses. */
export interface Bucket {
  get: (key: string) => Promise<{ arrayBuffer: () => Promise<ArrayBuffer> } | null>
  put: (
    key: string,
    value: ArrayBuffer,
    options?: { httpMetadata?: { contentType?: string } },
  ) => Promise<unknown>
  /** Deletes up to 1,000 keys at once; missing keys are ignored. */
  delete: (keys: string | string[]) => Promise<void>
  /** The first page (up to 1,000) of the keys under `prefix`. */
  list: (options: { prefix: string }) => Promise<{ objects: { key: string }[] }>
}

/**
 * What Cloudflare passes in: the database binding and the secrets set with Wrangler. Each way to sign in works once its
 * own secrets are set; Lichess needs none.
 */
export interface Env {
  DB: Database
  /** Signs session cookies; a long random string, never in Git. */
  SESSION_SECRET: string
  DISCORD_CLIENT_ID?: string | undefined
  DISCORD_CLIENT_SECRET?: string | undefined
  GOOGLE_CLIENT_ID?: string | undefined
  GOOGLE_CLIENT_SECRET?: string | undefined
  /** Cloud saves (`castle-vision-saves`); without it, signing in works and saving is unavailable. */
  SAVES?: Bucket | undefined
  /** The Cloudflare Access team guarding the owner's Stats page, such as `castle-vision.cloudflareaccess.com`. */
  ACCESS_TEAM_DOMAIN?: string | undefined
  /** That Access application's audience tag. */
  ACCESS_AUD?: string | undefined
}

/** What a handler needs besides the request, injectable for tests. */
export interface Deps {
  fetch: typeof fetch
  now: () => number
  /** Random bytes as base64url, for OAuth states and PKCE verifiers. */
  randomToken: () => string
  /** A new account's id (`ACCOUNT_ID` in accounts.ts). */
  newAccountId: () => string
}

export const defaultDeps = (): Deps => ({
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  randomToken: () => base64url(crypto.getRandomValues(new Uint8Array(24))),
  newAccountId: () => hex(crypto.getRandomValues(new Uint8Array(16))),
})

const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

export function base64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

/** The slice of a Pages Functions context the handlers use; nothing is set until the owner sets it up. */
export interface PagesContext {
  request: Request
  env: Partial<Env>
  /** A dynamic route's parts, such as `[provider]` in `functions/api/auth/[provider]/start.ts`. */
  params: Record<string, string | string[]>
}

/** The environment once the database and the session secret are set; null before (docs/plans/community-and-coach.md). */
export function configured(env: Partial<Env>): Env | null {
  const { DB, SESSION_SECRET } = env
  return DB && SESSION_SECRET ? { ...env, DB, SESSION_SECRET } : null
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
