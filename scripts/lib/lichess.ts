/**
 * Lichess data for course scripts: the opening explorer (needs a token) and cloud
 * evaluations, with the app's own Stockfish where Lichess has no evaluation.
 *
 * Every answer is cached under .cache/, so rebuilding a tree or rerunning a check asks
 * Lichess nothing new. Requests are made one at a time with a pause between them, and a
 * 429 waits a minute, as https://lichess.org/api asks.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Chess } from 'chess.js'
import { startStockfish, type LocalEngine } from './stockfish.ts'

const REQUEST_GAP_MS = 1_100
const RATE_LIMIT_WAIT_MS = 60_000
/** Depth of the local engine's search where Lichess has no evaluation. */
export const LOCAL_DEPTH = 18
export const MULTI_PV = 5
/** A mate counts as this many centipawns, less the moves to mate, signed. */
const MATE_CP = 10_000

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function readToken(): Promise<string | null> {
  if (process.env['LICHESS_TOKEN']) return process.env['LICHESS_TOKEN']
  try {
    const env = await readFile('.env.local', 'utf8')
    return /^LICHESS_TOKEN=(.+)$/m.exec(env)?.[1]?.trim() ?? null
  } catch {
    return null
  }
}

let lastRequest = 0

class RateLimited extends Error {
  override name = 'RateLimited'
}

/** Dropped connections and server errors are retried this often, waiting longer each time. */
const NETWORK_RETRIES = 5
const NETWORK_RETRY_MS = 10_000

/** `fetch`, retried when the connection drops or the server fails (a tree build runs for hours). */
async function fetchRetrying(url: string, init: RequestInit | undefined, attempt = 1): Promise<Response> {
  try {
    const response = await fetch(url, init)
    if (response.status < 500 || attempt > NETWORK_RETRIES) return response
  } catch (error) {
    // fetch rejects with a TypeError only for network failures.
    if (!(error instanceof TypeError) || attempt > NETWORK_RETRIES) throw error
  }
  console.log(`  (network trouble reaching Lichess, retrying, attempt ${attempt} of ${NETWORK_RETRIES})`)
  await sleep(NETWORK_RETRY_MS * attempt)
  return fetchRetrying(url, init, attempt + 1)
}

/**
 * GETs JSON politely; `null` for 404. On a 429, `wait` pauses a minute and asks again;
 * `give-up` throws {@link RateLimited}, for services the caller can do without.
 */
async function getJson(
  url: string,
  token?: string,
  onRateLimit: 'wait' | 'give-up' = 'wait',
): Promise<unknown> {
  const wait = lastRequest + REQUEST_GAP_MS - Date.now()
  if (wait > 0) await sleep(wait)
  lastRequest = Date.now()
  const response = await fetchRetrying(
    url,
    token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  )
  if (response.status === 404) return null
  if (response.status === 429) {
    if (onRateLimit === 'give-up') throw new RateLimited(url)
    console.log('  (rate-limited by Lichess, waiting a minute)')
    await sleep(RATE_LIMIT_WAIT_MS)
    return getJson(url, token, onRateLimit)
  }
  if (response.status === 401) throw new Error('Lichess refused the token (HTTP 401): check LICHESS_TOKEN.')
  if (!response.ok) throw new Error(`GET ${new URL(url).pathname} failed: HTTP ${response.status}`)
  return response.json()
}

interface CacheEntry<T> {
  fetchedAt: string
  value: T
}

const cacheFile = (folder: string, key: string) =>
  join('.cache', folder, `${createHash('sha1').update(key).digest('hex')}.json`)

async function readCache<T>(folder: string, key: string): Promise<CacheEntry<T> | null> {
  try {
    return JSON.parse(await readFile(cacheFile(folder, key), 'utf8')) as CacheEntry<T>
  } catch {
    return null
  }
}

async function writeCache<T>(folder: string, key: string, value: T): Promise<CacheEntry<T>> {
  const entry = { fetchedAt: new Date().toISOString(), value }
  await mkdir(join('.cache', folder), { recursive: true })
  await writeFile(cacheFile(folder, key), JSON.stringify(entry))
  return entry
}

async function cached<T>(folder: string, key: string, load: () => Promise<T>): Promise<CacheEntry<T>> {
  return (await readCache<T>(folder, key)) ?? writeCache(folder, key, await load())
}

/**
 * The explorer's raw answer for `url` (built by the app's `explorerUrl`), with when it was
 * first fetched: the date the statistics in a provenance log come from.
 */
export async function explorer(url: string, token: string): Promise<{ data: unknown; fetchedAt: string }> {
  const { value, fetchedAt } = await cached('explorer', url, () => getJson(url, token))
  return { data: value, fetchedAt }
}

const CASTLING: Readonly<Record<string, string>> = { e1h1: 'e1g1', e1a1: 'e1c1', e8h8: 'e8g8', e8a8: 'e8c8' }

/** A UCI move as chess.js plays it: Lichess writes castling as king-takes-rook. */
function readMove(fen: string, uci: string): { uci: string; san: string } | null {
  const chess = new Chess(fen)
  const normal = chess.get(uci.slice(0, 2) as never)?.type === 'k' ? (CASTLING[uci] ?? uci) : uci
  try {
    const move = chess.move({ from: normal.slice(0, 2), to: normal.slice(2, 4), promotion: normal[4] })
    return { uci: move.lan, san: move.san }
  } catch {
    return null
  }
}

export interface EngineCandidate {
  uci: string
  san: string
  /** Centipawns from the side to move. */
  cp: number
}

export interface EngineAnswer {
  source: 'lichess-cloud' | 'stockfish'
  depth: number
  candidates: EngineCandidate[]
}

interface CloudEval {
  depth: number
  pvs: { moves: string; cp?: number; mate?: number }[]
}

const mateCp = (mate: number) => Math.sign(mate) * (MATE_CP - Math.abs(mate))

const local: { engine: LocalEngine | null; positions: number } = { engine: null, positions: 0 }

/**
 * Cloud evaluations have a tighter rate limit than the explorer. Once Lichess says to slow
 * down, positions are searched locally for a while instead of waiting: the cloud is a
 * shortcut, not a necessity.
 */
const CLOUD_PAUSE_MS = 15 * 60_000
let cloudPausedUntil = 0

/** The cached or fetched cloud evaluation of `fen`; `null` when there is none or the cloud is paused. */
async function cloudEval(fen: string): Promise<CloudEval | null> {
  const hit = await readCache<CloudEval | null>('cloud-eval', fen)
  if (hit) return hit.value
  if (Date.now() < cloudPausedUntil) return null
  try {
    const url = `https://lichess.org/api/cloud-eval?multiPv=${MULTI_PV}&fen=${encodeURIComponent(fen)}`
    const value = (await getJson(url, undefined, 'give-up')) as CloudEval | null
    return (await writeCache('cloud-eval', fen, value)).value
  } catch (error) {
    if (!(error instanceof RateLimited)) throw error
    cloudPausedUntil = Date.now() + CLOUD_PAUSE_MS
    console.log('  (Lichess cloud evaluations are rate-limited: searching locally for 15 minutes)')
    return null
  }
}

/** How many positions the local engine had to search (Lichess had no evaluation). */
export const localSearches = (): number => local.positions

/**
 * The engine's best moves in `fen`, best first, scored from the side to move: Lichess's
 * cloud evaluation when it has one, otherwise the local Stockfish's. `null` when the
 * position has no legal moves.
 */
export async function evaluate(fen: string): Promise<EngineAnswer | null> {
  const data = await cloudEval(fen)
  const sign = fen.split(' ')[1] === 'w' ? 1 : -1
  if (data && data.pvs.length > 0) {
    return {
      source: 'lichess-cloud',
      depth: data.depth,
      candidates: data.pvs.flatMap((pv) => {
        const move = readMove(fen, pv.moves.split(' ')[0] ?? '')
        if (!move) return []
        return [{ ...move, cp: sign * (pv.mate === undefined ? (pv.cp ?? 0) : mateCp(pv.mate)) }]
      }),
    }
  }
  if (new Chess(fen).moves().length === 0) return null
  const { value: lines } = await cached('stockfish', `${fen}|${LOCAL_DEPTH}|${MULTI_PV}`, async () => {
    local.engine ??= await startStockfish()
    local.positions += 1
    return local.engine.analyse(fen, { depth: LOCAL_DEPTH, multiPv: MULTI_PV })
  })
  return {
    source: 'stockfish',
    depth: LOCAL_DEPTH,
    candidates: lines.flatMap((line) => {
      const move = readMove(fen, line.move)
      if (!move) return []
      return [{ ...move, cp: line.mate === null ? (line.cp ?? 0) : mateCp(line.mate) }]
    }),
  }
}

/** Stops the local engine, if one was started. */
export function stopEngine(): void {
  local.engine?.quit()
}
