import { describe, expect, it, vi } from 'vitest'
import { fetchChessComGames } from './chesscom'
import { DEFAULT_IMPORT_OPTIONS, type ImportOptions } from './importOptions'
import { GameImportError } from './pgnImport'

const pgn = (white: string, black: string, moves: string) =>
  `[White "${white}"]\n[Black "${black}"]\n[Result "*"]\n[TimeControl "600"]\n\n${moves} *`

let uuid = 0
const game = (overrides: Record<string, unknown> = {}) => {
  uuid += 1
  return {
    url: `https://www.chess.com/game/live/${uuid}`,
    pgn: pgn('Owner', 'Rival', '1. e4 e5'),
    uuid: `u${uuid}`,
    end_time: 1_000 + uuid,
    time_class: 'rapid',
    rules: 'chess',
    rated: true,
    ...overrides,
  }
}

const ARCHIVES = 'https://api.chess.com/pub/player/owner/games/archives'
const month = (m: string) => `https://api.chess.com/pub/player/owner/games/2026/${m}`

/** Answers each URL from `routes`; anything else is a 404. */
function fakeFetch(routes: Record<string, unknown>, status: Record<string, number> = {}) {
  return vi.fn<typeof fetch>(async (url) => {
    const key = String(url)
    if (status[key]) return new Response('', { status: status[key] })
    return key in routes ? Response.json(routes[key]) : new Response('', { status: 404 })
  })
}

const options = (overrides: Partial<ImportOptions> = {}): ImportOptions => ({
  ...DEFAULT_IMPORT_OPTIONS,
  ...overrides,
})

describe('fetchChessComGames', () => {
  it('reads the newest months first and keeps the chosen speeds, newest first', async () => {
    const older = game({ end_time: 10 })
    const newer = game({ end_time: 20 })
    const fetcher = fakeFetch({
      [ARCHIVES]: { archives: [month('10'), month('11')] },
      [month('11')]: {
        games: [older, game({ time_class: 'bullet' }), game({ rules: 'chess960' }), newer, { not: 'a game' }],
      },
      [month('10')]: { games: [game({ end_time: 5 })] },
    })
    const { games, report } = await fetchChessComGames(' Owner ', options(), { fetcher })
    expect(games.map((g) => g.id)).toEqual([
      `chesscom:${newer.uuid}`,
      `chesscom:${older.uuid}`,
      expect.any(String),
    ])
    expect(games[0]).toMatchObject({
      source: 'chesscom',
      url: newer.url,
      playerColor: 'white',
      timeClass: 'rapid',
      moves: ['e2e4', 'e7e5'],
    })
    expect(report).toEqual({ kept: 3, filtered: 2, unreadable: 0 })
  })

  it('takes bullet when asked, and only rated games when asked', async () => {
    const routes = {
      [ARCHIVES]: { archives: [month('11')] },
      [month('11')]: { games: [game({ time_class: 'bullet' }), game({ rated: false }), game()] },
    }
    const bullet = await fetchChessComGames('owner', options({ speeds: ['bullet'] }), {
      fetcher: fakeFetch(routes),
    })
    expect(bullet.games.map((g) => g.timeClass)).toEqual(['bullet'])
    const rated = await fetchChessComGames('owner', options({ ratedOnly: true }), {
      fetcher: fakeFetch(routes),
    })
    expect(rated.report).toEqual({ kept: 1, filtered: 2, unreadable: 0 })
  })

  it('stops reading months once it has enough games, and reads every month for all', async () => {
    const routes = {
      [ARCHIVES]: { archives: [month('09'), month('10'), month('11')] },
      [month('11')]: { games: Array.from({ length: 30 }, () => game()) },
      [month('10')]: { games: [game()] },
      [month('09')]: { games: [game()] },
    }
    const limited = fakeFetch(routes)
    expect(
      (await fetchChessComGames('owner', options({ count: 25 }), { fetcher: limited })).games,
    ).toHaveLength(25)
    expect(limited).toHaveBeenCalledTimes(2)
    const all = fakeFetch(routes)
    expect(
      (await fetchChessComGames('owner', options({ count: 'all' }), { fetcher: all })).games,
    ).toHaveLength(32)
    expect(all).toHaveBeenCalledTimes(4)
  })

  it('skips games whose moves cannot be replayed', async () => {
    const fetcher = fakeFetch({
      [ARCHIVES]: { archives: [month('11')] },
      [month('11')]: { games: [game({ pgn: pgn('Owner', 'Rival', '1. e4 e5 2. Ke3') }), game()] },
    })
    const { games, report } = await fetchChessComGames('owner', options(), { fetcher })
    expect(games).toHaveLength(1)
    expect(report.unreadable).toBe(1)
  })

  it('explains an unknown player, rate limiting and a bad username', async () => {
    await expect(fetchChessComGames('owner', options(), { fetcher: fakeFetch({}) })).rejects.toThrow(
      'no player with that username',
    )
    await expect(
      fetchChessComGames('owner', options(), { fetcher: fakeFetch({}, { [ARCHIVES]: 429 }) }),
    ).rejects.toThrow('slow down')
    await expect(fetchChessComGames('not a name!', options(), { fetcher: fakeFetch({}) })).rejects.toThrow(
      GameImportError,
    )
  })

  it('explains a network failure', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Promise.reject(new TypeError('Failed to fetch')))
    await expect(fetchChessComGames('owner', options(), { fetcher })).rejects.toThrow('internet connection')
  })
})
