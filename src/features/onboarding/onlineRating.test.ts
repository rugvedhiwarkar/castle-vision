import { describe, expect, it } from 'vitest'
import { chessComRating, fetchOnlineRating, lichessRating, RatingLookupError } from './onlineRating'

const answer = (status: number, body: unknown): typeof fetch => {
  const fetcher = async () => new Response(JSON.stringify(body), { status })
  return fetcher as typeof fetch
}

describe('lichessRating', () => {
  it('takes rapid first, then blitz, then classical, skipping speeds never played', () => {
    const perfs = {
      bullet: { games: 900, rating: 1900, rd: 50, prog: 0 },
      rapid: { games: 0, rating: 1500, rd: 500, prog: 0, prov: true },
      blitz: { games: 40, rating: 1612.4, rd: 80, prog: 3 },
    }
    expect(lichessRating({ username: 'Asha', perfs })).toEqual({
      site: 'lichess',
      username: 'Asha',
      speed: 'blitz',
      rating: 1612,
      provisional: false,
    })
  })

  it('says when a rating is still provisional', () => {
    const perfs = { rapid: { games: 3, rating: 1720, rd: 230, prog: 0, prov: true } }
    expect(lichessRating({ username: 'Asha', perfs })).toMatchObject({ speed: 'rapid', provisional: true })
  })

  it('explains closed accounts and players with no games', () => {
    expect(() => lichessRating({ username: 'Gone', disabled: true })).toThrow('closed')
    expect(() => lichessRating({ username: 'New', perfs: {} })).toThrow(RatingLookupError)
  })
})

describe('chessComRating', () => {
  it('takes rapid, or blitz when rapid was never played', () => {
    const record = { win: 10, loss: 8, draw: 2 }
    expect(
      chessComRating(
        {
          chess_rapid: { last: { rating: 980, date: 1, rd: 60 }, record },
          chess_blitz: { last: { rating: 870 }, record },
        },
        'asha',
      ),
    ).toMatchObject({ site: 'chesscom', speed: 'rapid', rating: 980 })
    expect(
      chessComRating({ chess_blitz: { last: { rating: 870, date: 1, rd: 60 }, record } }, 'asha'),
    ).toMatchObject({ speed: 'blitz', rating: 870 })
  })

  it('explains a player with no rapid or blitz games', () => {
    expect(() => chessComRating({ chess_daily: { last: { rating: 1200 } } }, 'asha')).toThrow(
      'no rapid or blitz',
    )
  })
})

describe('fetchOnlineRating', () => {
  const lichessUser = { username: 'Asha', perfs: { rapid: { games: 12, rating: 1400 } } }

  it('reads the rating from the site', async () => {
    await expect(
      fetchOnlineRating('lichess', ' Asha ', { fetcher: answer(200, lichessUser) }),
    ).resolves.toMatchObject({
      rating: 1400,
    })
  })

  it('asks the right address, with the username made safe', async () => {
    const asked: string[] = []
    const fetcher = (async (url: string) => {
      asked.push(url)
      return new Response(
        JSON.stringify({ chess_rapid: { last: { rating: 1 }, record: { win: 1, loss: 0, draw: 0 } } }),
      )
    }) as typeof fetch
    await fetchOnlineRating('chesscom', 'Asha_K', { fetcher })
    expect(asked).toEqual(['https://api.chess.com/pub/player/asha_k/stats'])
  })

  it('turns every failure into words a player can act on', async () => {
    await expect(fetchOnlineRating('lichess', 'a b', { fetcher: answer(200, lichessUser) })).rejects.toThrow(
      "doesn't look like a Lichess username",
    )
    await expect(fetchOnlineRating('lichess', 'nobody', { fetcher: answer(404, {}) })).rejects.toThrow(
      'Lichess has no player called nobody',
    )
    await expect(fetchOnlineRating('chesscom', 'busy', { fetcher: answer(429, {}) })).rejects.toThrow(
      'slow down',
    )
    await expect(fetchOnlineRating('lichess', 'odd', { fetcher: answer(200, { nope: 1 }) })).rejects.toThrow(
      'could not read',
    )
    const offline = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    await expect(fetchOnlineRating('chesscom', 'asha', { fetcher: offline })).rejects.toThrow(
      'Could not reach',
    )
  })
})
