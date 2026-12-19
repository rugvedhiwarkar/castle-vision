import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'
import {
  createTablebaseClient,
  RATE_LIMIT_PAUSE_MS,
  TablebaseError,
  tablebaseUrl,
  type TablebaseCache,
} from './tablebase'

const FEN = '8/8/8/8/8/8/1Q6/K6k b - - 0 1'

const ANSWER = {
  checkmate: false,
  stalemate: false,
  dtz: -14,
  dtm: -14,
  category: 'loss',
  moves: [
    {
      uci: 'h1g1',
      san: 'Kg1',
      zeroing: false,
      checkmate: false,
      stalemate: false,
      dtz: 13,
      dtm: 13,
      category: 'win',
    },
  ],
}

function memoryCache(): TablebaseCache & { entries: Map<string, unknown> } {
  const entries = new Map<string, unknown>()
  return {
    entries,
    get: async (url) => entries.get(url),
    put: async (url, data) => {
      entries.set(url, data)
    },
  }
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

describe('the Lichess tablebase client', () => {
  it('asks once, then answers from the cache', async () => {
    let calls = 0
    const client = createTablebaseClient({
      cache: memoryCache(),
      now: () => 0,
      fetchImpl: async () => {
        calls++
        return json(ANSWER)
      },
    })
    expect((await client.lookup(FEN)).category).toBe('loss')
    expect((await client.lookup(FEN)).moves[0]?.san).toBe('Kg1')
    expect(calls).toBe(1)
  })

  it('sends one request at a time', async () => {
    let inFlight = 0
    let most = 0
    const client = createTablebaseClient({
      cache: memoryCache(),
      now: () => 0,
      fetchImpl: async () => {
        inFlight++
        most = Math.max(most, inFlight)
        await new Promise((done) => setTimeout(done, 5))
        inFlight--
        return json(ANSWER)
      },
    })
    await Promise.all(['a', 'b', 'c'].map((tag) => client.lookup(`${FEN} ${tag}`)))
    expect(most).toBe(1)
  })

  it('pauses for a minute after "too many requests"', async () => {
    let time = 0
    let calls = 0
    const client = createTablebaseClient({
      cache: memoryCache(),
      now: () => time,
      fetchImpl: async () => (++calls === 1 ? new Response('', { status: 429 }) : json(ANSWER)),
    })
    await expect(client.lookup(FEN)).rejects.toEqual(new TablebaseError('rate-limited'))
    await expect(client.lookup(FEN)).rejects.toEqual(new TablebaseError('rate-limited'))
    expect(calls).toBe(1)
    time = RATE_LIMIT_PAUSE_MS
    expect((await client.lookup(FEN)).category).toBe('loss')
  })

  it('reports being offline and keeps working afterwards', async () => {
    let online = false
    const client = createTablebaseClient({
      cache: memoryCache(),
      now: () => 0,
      fetchImpl: async () => {
        if (!online) throw new TypeError('Failed to fetch')
        return json(ANSWER)
      },
    })
    await expect(client.lookup(FEN)).rejects.toEqual(new TablebaseError('offline'))
    online = true
    expect((await client.lookup(FEN)).dtz).toBe(-14)
  })

  it('rejects answers in an unexpected shape, without caching them', async () => {
    const cache = memoryCache()
    const client = createTablebaseClient({
      cache,
      now: () => 0,
      fetchImpl: async () => json({ category: 'odd' }),
    })
    await expect(client.lookup(FEN)).rejects.toThrow(ZodError)
    expect(cache.entries.size).toBe(0)
  })

  it('writes the position into the URL with underscores', () => {
    expect(tablebaseUrl(FEN)).toBe(
      'https://tablebase.lichess.ovh/standard?fen=8%2F8%2F8%2F8%2F8%2F8%2F1Q6%2FK6k_b_-_-_0_1',
    )
  })
})
