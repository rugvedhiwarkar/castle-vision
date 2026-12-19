import { z } from 'zod'
import { APP_ID } from '../storage/names'

/**
 * The Lichess tablebase (https://lichess.org/api#tag/Tablebase): perfect results for positions
 * of up to seven pieces. It needs no token. Lichess asks for one request at a time and a
 * minute's pause after "too many requests", so requests queue behind each other and a 429
 * stops all requests for a minute. Answers never change, so each is cached for good.
 */

export const TABLEBASE_HOST = 'https://tablebase.lichess.ovh'

/** Results as Lichess names them, from the side to move's view. */
export const CATEGORIES = [
  'win',
  'unknown',
  'syzygy-win',
  'maybe-win',
  'cursed-win',
  'draw',
  'blessed-loss',
  'maybe-loss',
  'syzygy-loss',
  'loss',
] as const
export type Category = (typeof CATEGORIES)[number]

const shared = {
  category: z.enum(CATEGORIES),
  dtz: z.number().int().nullable(),
  dtm: z.number().int().nullable().optional(),
  checkmate: z.boolean(),
  stalemate: z.boolean(),
}

const responseSchema = z.object({
  ...shared,
  moves: z.array(
    z.object({ ...shared, uci: z.string().min(4), san: z.string().min(1), zeroing: z.boolean() }),
  ),
})

export type TablebaseResponse = z.output<typeof responseSchema>

export const decodeTablebase = (data: unknown): TablebaseResponse => responseSchema.parse(data)

export const tablebaseUrl = (fen: string): string =>
  `${TABLEBASE_HOST}/standard?${new URLSearchParams({ fen: fen.replaceAll(' ', '_') })}`

export type TablebaseProblem = 'rate-limited' | 'offline' | 'unavailable'

export class TablebaseError extends Error {
  override name = 'TablebaseError'
  readonly problem: TablebaseProblem

  constructor(problem: TablebaseProblem) {
    super(`Lichess tablebase request failed: ${problem}`)
    this.problem = problem
  }
}

export interface TablebaseCache {
  get(url: string): Promise<unknown>
  put(url: string, data: unknown): Promise<void>
}

/** Lichess asks clients to wait a minute after a "too many requests" answer. */
export const RATE_LIMIT_PAUSE_MS = 60_000

export interface TablebaseClientOptions {
  cache: TablebaseCache
  now: () => number
  fetchImpl?: typeof fetch
}

export interface TablebaseClient {
  lookup(fen: string, signal?: AbortSignal): Promise<TablebaseResponse>
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

export function createTablebaseClient({
  cache,
  now,
  fetchImpl = fetch,
}: TablebaseClientOptions): TablebaseClient {
  let queue: Promise<unknown> = Promise.resolve()
  let pausedUntil = 0

  async function request(url: string, signal?: AbortSignal): Promise<TablebaseResponse> {
    if (now() < pausedUntil) throw new TablebaseError('rate-limited')
    let response: Response
    try {
      response = await fetchImpl(url, { signal })
    } catch (error) {
      if (isAbort(error)) throw error
      throw new TablebaseError('offline')
    }
    if (response.status === 429) {
      pausedUntil = now() + RATE_LIMIT_PAUSE_MS
      throw new TablebaseError('rate-limited')
    }
    if (!response.ok) throw new TablebaseError('unavailable')
    const data: unknown = await response.json()
    const decoded = decodeTablebase(data)
    await cache.put(url, data)
    return decoded
  }

  return {
    async lookup(fen, signal) {
      const url = tablebaseUrl(fen)
      const cached = await cache.get(url)
      if (cached !== undefined) return decodeTablebase(cached)
      // Chain onto the queue so only one request is ever in flight.
      const result = queue.then(() => request(url, signal))
      queue = result.catch(() => undefined)
      return result
    },
  }
}

/** A {@link TablebaseCache} in the browser's Cache Storage; a no-op where that is unavailable. */
export function cacheStorageTablebaseCache(name = `${APP_ID}-tablebase-v1`): TablebaseCache {
  const open = async () => ('caches' in globalThis ? caches.open(name) : undefined)
  return {
    async get(url) {
      try {
        const response = await (await open())?.match(url)
        return response ? ((await response.json()) as unknown) : undefined
      } catch {
        return undefined
      }
    },
    async put(url, data) {
      try {
        await (
          await open()
        )?.put(url, new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } }))
      } catch {
        // A full or unavailable cache only costs a refetch next time.
      }
    },
  }
}
