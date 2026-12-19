import { describe, expect, it, vi } from 'vitest'
import {
  decodeExplorer,
  ExplorerError,
  explorerUrl,
  fetchExplorer,
  MAX_AGE_MS,
  type CachedEntry,
  type ExplorerCache,
  type ExplorerQuery,
} from './explorer'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

const QUERY: ExplorerQuery = {
  database: 'lichess',
  fen: START,
  speeds: ['rapid', 'blitz'],
  ratings: [1200, 1000],
}

const SAMPLE = {
  opening: null,
  white: 60,
  draws: 10,
  black: 30,
  moves: [
    {
      uci: 'e2e4',
      san: 'e4',
      averageRating: 1300,
      white: 40,
      draws: 5,
      black: 15,
      game: null,
      opening: null,
    },
    {
      uci: 'd2d4',
      san: 'd4',
      averageRating: 1310,
      white: 20,
      draws: 5,
      black: 15,
      game: null,
      opening: null,
    },
  ],
  topGames: [],
}

const memoryCache = (
  initial: Record<string, CachedEntry> = {},
): ExplorerCache & { entries: Map<string, CachedEntry> } => {
  const entries = new Map(Object.entries(initial))
  return {
    entries,
    get: async (url) => entries.get(url),
    put: async (url, entry) => void entries.set(url, entry),
  }
}

const status = (code: number) => vi.fn<typeof fetch>(async () => new Response('', { status: code }))

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

describe('explorerUrl', () => {
  it('orders filters canonically so equivalent queries share a URL', () => {
    const url = new URL(explorerUrl(QUERY))
    expect(url.origin + url.pathname).toBe('https://explorer.lichess.org/lichess')
    expect(url.searchParams.get('speeds')).toBe('blitz,rapid')
    expect(url.searchParams.get('ratings')).toBe('1000,1200')
    expect(url.searchParams.get('fen')).toBe(START)
    expect(explorerUrl({ ...QUERY, speeds: ['blitz', 'rapid'], ratings: [1000, 1200] })).toBe(
      explorerUrl(QUERY),
    )
  })

  it('leaves out Lichess-only filters for master games', () => {
    const url = new URL(explorerUrl({ ...QUERY, database: 'masters' }))
    expect(url.pathname).toBe('/masters')
    expect(url.searchParams.has('speeds')).toBe(false)
    expect(url.searchParams.has('ratings')).toBe(false)
  })
})

describe('decodeExplorer', () => {
  it('adds totals', () => {
    const position = decodeExplorer(SAMPLE)
    expect(position.total).toBe(100)
    expect(position.moves[0]).toEqual({
      uci: 'e2e4',
      san: 'e4',
      averageRating: 1300,
      white: 40,
      draws: 5,
      black: 15,
      total: 60,
    })
  })

  it('rejects malformed responses', () => {
    expect(() => decodeExplorer({ moves: 'nope' })).toThrow(/white|moves/)
  })
})

describe('fetchExplorer', () => {
  it('fetches with the token and caches the answer', async () => {
    const cache = memoryCache()
    const fetchImpl = vi.fn<typeof fetch>(async () => ok(SAMPLE))
    const answer = await fetchExplorer(QUERY, { token: 'tok', cache, now: 5, fetchImpl })
    expect(answer).toMatchObject({ stale: false, position: { total: 100 } })
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toEqual({ Authorization: 'Bearer tok' })
    expect(cache.entries.get(explorerUrl(QUERY))).toEqual({ data: SAMPLE, fetchedAt: 5 })
  })

  it('answers from a fresh cache entry without asking Lichess', async () => {
    const cache = memoryCache({ [explorerUrl(QUERY)]: { data: SAMPLE, fetchedAt: 0 } })
    const fetchImpl = vi.fn<typeof fetch>()
    expect(await fetchExplorer(QUERY, { token: 't', cache, now: MAX_AGE_MS - 1, fetchImpl })).toMatchObject({
      stale: false,
    })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('falls back to an old cache entry when offline or rate-limited', async () => {
    const cache = memoryCache({ [explorerUrl(QUERY)]: { data: SAMPLE, fetchedAt: 0 } })
    const offline = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(
      await fetchExplorer(QUERY, { token: 't', cache, now: MAX_AGE_MS, fetchImpl: offline }),
    ).toMatchObject({
      stale: true,
    })
    const limited = vi.fn<typeof fetch>(async () => new Response('', { status: 429 }))
    expect(
      await fetchExplorer(QUERY, { token: 't', cache, now: MAX_AGE_MS, fetchImpl: limited }),
    ).toMatchObject({
      stale: true,
    })
  })

  it('reports problems it cannot hide', async () => {
    const cache = memoryCache()
    await expect(fetchExplorer(QUERY, { token: 't', cache, now: 0, fetchImpl: status(401) })).rejects.toEqual(
      new ExplorerError('unauthorized'),
    )
    await expect(
      fetchExplorer(QUERY, { token: 't', cache, now: 0, fetchImpl: status(429) }),
    ).rejects.toHaveProperty('problem', 'rate-limited')
    await expect(
      fetchExplorer(QUERY, { token: 't', cache, now: 0, fetchImpl: status(503) }),
    ).rejects.toHaveProperty('problem', 'unavailable')
  })

  it('passes aborts through', async () => {
    const aborted = vi.fn<typeof fetch>(async () => {
      throw new DOMException('aborted', 'AbortError')
    })
    await expect(
      fetchExplorer(QUERY, { token: 't', cache: memoryCache(), now: 0, fetchImpl: aborted }),
    ).rejects.toHaveProperty('name', 'AbortError')
  })
})
