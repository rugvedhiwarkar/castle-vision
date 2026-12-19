import { z } from 'zod'
import { APP_ID } from '../storage/names'

/**
 * The Lichess opening explorer (https://lichess.org/api#tag/Opening-Explorer): move
 * statistics for a position from rated Lichess games or from master games. Requests need
 * a Lichess token. Responses are cached by URL (without the token), so positions seen
 * once still load offline, and the service is not asked twice for the same thing.
 */

export const EXPLORER_HOST = 'https://explorer.lichess.org'

export type ExplorerDatabase = 'lichess' | 'masters'

export const SPEEDS = ['bullet', 'blitz', 'rapid', 'classical', 'correspondence'] as const
export type Speed = (typeof SPEEDS)[number]

/** Rating groups: each runs from its value to the next (0 = below 1000, 2500 = 2500 and up). */
export const RATING_GROUPS = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500] as const
export type RatingGroup = (typeof RATING_GROUPS)[number]

export interface ExplorerQuery {
  database: ExplorerDatabase
  fen: string
  /** Lichess database only. */
  speeds: readonly Speed[]
  /** Lichess database only. */
  ratings: readonly RatingGroup[]
}

/** Moves listed per position. */
const MOVE_LIMIT = 16

/** A stable URL per query, so equivalent queries share a cache entry. */
export function explorerUrl({ database, fen, speeds, ratings }: ExplorerQuery): string {
  const params = new URLSearchParams({ variant: 'standard', fen, moves: String(MOVE_LIMIT), topGames: '0' })
  if (database === 'lichess') {
    params.set('recentGames', '0')
    params.set('speeds', SPEEDS.filter((speed) => speeds.includes(speed)).join(','))
    params.set('ratings', RATING_GROUPS.filter((group) => ratings.includes(group)).join(','))
  }
  return `${EXPLORER_HOST}/${database}?${params}`
}

const openingSchema = z.object({ eco: z.string(), name: z.string() }).nullable()

const responseSchema = z.object({
  opening: openingSchema.optional(),
  white: z.number().int().nonnegative(),
  draws: z.number().int().nonnegative(),
  black: z.number().int().nonnegative(),
  moves: z.array(
    z.object({
      uci: z.string().min(4),
      san: z.string().min(1),
      averageRating: z.number().optional(),
      white: z.number().int().nonnegative(),
      draws: z.number().int().nonnegative(),
      black: z.number().int().nonnegative(),
    }),
  ),
})

export interface Results {
  white: number
  draws: number
  black: number
  total: number
}

export interface ExplorerMove extends Results {
  uci: string
  san: string
  averageRating: number | null
}

export interface ExplorerPosition extends Results {
  opening: { eco: string; name: string } | null
  moves: readonly ExplorerMove[]
}

const withTotal = <T extends Omit<Results, 'total'>>(results: T): T & { total: number } => ({
  ...results,
  total: results.white + results.draws + results.black,
})

export function decodeExplorer(data: unknown): ExplorerPosition {
  const parsed = responseSchema.parse(data)
  return withTotal({
    opening: parsed.opening ?? null,
    white: parsed.white,
    draws: parsed.draws,
    black: parsed.black,
    moves: parsed.moves.map((move) =>
      withTotal({
        uci: move.uci,
        san: move.san,
        averageRating: move.averageRating ?? null,
        white: move.white,
        draws: move.draws,
        black: move.black,
      }),
    ),
  })
}

export type ExplorerProblem = 'unauthorized' | 'rate-limited' | 'offline' | 'unavailable'

export class ExplorerError extends Error {
  override name = 'ExplorerError'
  readonly problem: ExplorerProblem

  constructor(problem: ExplorerProblem) {
    super(`Opening explorer request failed: ${problem}`)
    this.problem = problem
  }
}

export interface CachedEntry {
  data: unknown
  fetchedAt: number
}

export interface ExplorerCache {
  get(url: string): Promise<CachedEntry | undefined>
  put(url: string, entry: CachedEntry): Promise<void>
}

/** Cached answers are reused for a week; the statistics change slowly. */
export const MAX_AGE_MS = 7 * 86_400_000

export interface ExplorerAnswer {
  position: ExplorerPosition
  /** Served from an outdated cache entry because Lichess could not be reached. */
  stale: boolean
}

export interface FetchOptions {
  token: string
  cache: ExplorerCache
  now: number
  fetchImpl?: typeof fetch
  signal?: AbortSignal
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

export async function fetchExplorer(
  query: ExplorerQuery,
  { token, cache, now, fetchImpl = fetch, signal }: FetchOptions,
): Promise<ExplorerAnswer> {
  const url = explorerUrl(query)
  const cached = await cache.get(url)
  if (cached && now - cached.fetchedAt < MAX_AGE_MS)
    return { position: decodeExplorer(cached.data), stale: false }

  const fallback = (problem: ExplorerProblem): ExplorerAnswer => {
    if (cached) return { position: decodeExplorer(cached.data), stale: true }
    throw new ExplorerError(problem)
  }

  let response: Response
  try {
    response = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` }, signal })
  } catch (error) {
    if (isAbort(error)) throw error
    return fallback('offline')
  }
  if (response.status === 401) throw new ExplorerError('unauthorized')
  if (response.status === 429) return fallback('rate-limited')
  if (!response.ok) return fallback('unavailable')

  const data: unknown = await response.json()
  const position = decodeExplorer(data)
  await cache.put(url, { data, fetchedAt: now })
  return { position, stale: false }
}

const FETCHED_AT = `x-${APP_ID}-fetched-at`

/** An {@link ExplorerCache} in the browser's Cache Storage; a no-op where that is unavailable. */
export function cacheStorageExplorerCache(name = `${APP_ID}-explorer-v1`): ExplorerCache {
  const open = async () => ('caches' in globalThis ? caches.open(name) : undefined)
  return {
    async get(url) {
      try {
        const response = await (await open())?.match(url)
        if (!response) return undefined
        return { data: await response.json(), fetchedAt: Number(response.headers.get(FETCHED_AT)) || 0 }
      } catch {
        return undefined
      }
    },
    async put(url, { data, fetchedAt }) {
      try {
        await (
          await open()
        )?.put(
          url,
          new Response(JSON.stringify(data), {
            headers: { 'Content-Type': 'application/json', [FETCHED_AT]: String(fetchedAt) },
          }),
        )
      } catch {
        // A full or unavailable cache only costs a refetch next time.
      }
    },
  }
}
