import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_IMPORT_OPTIONS, type ImportOptions } from './importOptions'
import { exportUrl, fetchLichessGames, lines } from './lichess'

const PGN = (id: string) =>
  `[Event "Rated blitz game"]\n[Site "https://lichess.org/${id}"]\n[White "Owner"]\n[Black "Rival"]\n[Result "1-0"]\n[TimeControl "300+3"]\n\n1. e4 { [%clk 0:05:00] } 1... e5 { [%clk 0:05:00] } 1-0`

let counter = 0
const game = (overrides: Record<string, unknown> = {}) => {
  counter += 1
  const id = `g${counter}`
  return {
    id,
    rated: true,
    variant: 'standard',
    speed: 'blitz',
    players: { white: { user: { name: 'Owner' } }, black: { user: { name: 'Rival' } } },
    pgn: PGN(id),
    ...overrides,
  }
}

/** A response whose body streams `text` in small chunks that cut across lines. */
const streamed = (text: string, chunk = 7) =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        const bytes = new TextEncoder().encode(text)
        for (let i = 0; i < bytes.length; i += chunk) controller.enqueue(bytes.slice(i, i + chunk))
        controller.close()
      },
    }),
  )

const ndjson = (...games: unknown[]) => games.map((g) => JSON.stringify(g)).join('\n') + '\n'

const options = (overrides: Partial<ImportOptions> = {}): ImportOptions => ({
  ...DEFAULT_IMPORT_OPTIONS,
  ...overrides,
})

/** A fake Lichess that always answers with `code`. */
const status = (code: number) => vi.fn<typeof fetch>(async () => new Response('', { status: code }))

describe('lines', () => {
  it('rebuilds lines split across chunks and skips blank ones', async () => {
    const collected: string[] = []
    for await (const line of lines(streamed('{"a":1}\n\n{"b":2}\n{"c":3}', 3).body ?? new ReadableStream())) {
      collected.push(line)
    }
    expect(collected).toEqual(['{"a":1}', '{"b":2}', '{"c":3}'])
  })
})

describe('exportUrl', () => {
  it('asks Lichess for the chosen speeds, with clocks, and rated games when asked', () => {
    const url = new URL(exportUrl('Owner', options({ speeds: ['bullet', 'daily'], ratedOnly: true })))
    expect(url.pathname).toBe('/api/games/user/Owner')
    expect(url.searchParams.get('perfType')).toBe('ultraBullet,bullet,correspondence')
    expect(url.searchParams.get('rated')).toBe('true')
    expect(url.searchParams.get('clocks')).toBe('true')
    expect(new URL(exportUrl('Owner', options())).searchParams.has('rated')).toBe(false)
  })
})

describe('fetchLichessGames', () => {
  it('keeps human, standard games of the chosen speeds and stops once it has enough', async () => {
    const wanted = [game(), game({ speed: 'rapid' })]
    const last = game()
    const body = ndjson(
      wanted[0],
      game({ players: { white: { user: { name: 'Owner' } }, black: { aiLevel: 5 } } }),
      game({
        players: { white: { user: { name: 'Owner' } }, black: { user: { name: 'Bot', title: 'BOT' } } },
      }),
      game({ variant: 'chess960' }),
      wanted[1],
      last,
    )
    const fetcher = vi.fn<typeof fetch>(async () => streamed(body))
    const { games, report } = await fetchLichessGames('Owner', options({ count: 25 }), { fetcher })
    expect(games.map((g) => g.id)).toEqual([...wanted, last].map((g) => `lichess:${g.id}`))
    expect(games[0]).toMatchObject({
      source: 'lichess',
      url: `https://lichess.org/${wanted[0]?.id}`,
      playerColor: 'white',
      timeClass: 'blitz',
      clocks: [300_000, 300_000],
    })
    expect(report).toEqual({ kept: 3, filtered: 3, unreadable: 0 })
  })

  it('keeps games against bots when asked to', async () => {
    const body = ndjson(game({ players: { white: { user: { name: 'Owner' } }, black: { aiLevel: 3 } } }))
    const fetcher = vi.fn<typeof fetch>(async () => streamed(body))
    const { games } = await fetchLichessGames('Owner', options({ skipBots: false }), { fetcher })
    expect(games).toHaveLength(1)
  })

  it('stops reading at the requested number of games', async () => {
    const body = ndjson(...Array.from({ length: 40 }, () => game()))
    const fetcher = vi.fn<typeof fetch>(async () => streamed(body))
    const { games } = await fetchLichessGames('Owner', options({ count: 25 }), { fetcher })
    expect(games).toHaveLength(25)
  })

  it('explains an unknown player, rate limiting, no speeds and a bad username', async () => {
    await expect(fetchLichessGames('Owner', options(), { fetcher: status(404) })).rejects.toThrow(
      'no player with that username',
    )
    await expect(fetchLichessGames('Owner', options(), { fetcher: status(429) })).rejects.toThrow('slow down')
    await expect(
      fetchLichessGames('Owner', options({ speeds: [] }), { fetcher: status(200) }),
    ).rejects.toThrow('at least one speed')
    await expect(fetchLichessGames('no spaces!', options(), { fetcher: status(200) })).rejects.toThrow(
      'not a valid Lichess username',
    )
  })
})
