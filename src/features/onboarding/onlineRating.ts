import { z } from 'zod'

/**
 * A player's rating read from their public profile on Lichess or Chess.com. Both publish
 * ratings without sign-in and allow reading them from the browser. Rapid comes first: it is
 * the speed closest to how people train here; blitz (and on Lichess classical) stand in when
 * the player has no rapid games.
 * https://lichess.org/api#tag/Users/operation/apiUser
 * https://www.chess.com/news/view/published-data-api#pubapi-endpoint-stats
 */

export const RATING_SITES = ['lichess', 'chesscom'] as const
export type RatingSite = (typeof RATING_SITES)[number]

export const RATING_SITE_NAMES: Readonly<Record<RatingSite, string>> = {
  lichess: 'Lichess',
  chesscom: 'Chess.com',
}

export const RATING_SITE_OPTIONS = RATING_SITES.map((value) => ({ value, label: RATING_SITE_NAMES[value] }))

export type RatingSpeed = 'rapid' | 'blitz' | 'classical'

export interface OnlineRating {
  site: RatingSite
  username: string
  speed: RatingSpeed
  rating: number
  /** The site is not yet sure of it (Lichess marks ratings from too few games). */
  provisional: boolean
}

export class RatingLookupError extends Error {
  override name = 'RatingLookupError'
}

/** Usernames on both sites: letters, digits, `_` and `-`. */
const USERNAME = /^[\w-]{2,30}$/

const lichessPerf = z.object({ games: z.number(), rating: z.number(), prov: z.boolean().optional() })
const lichessUser = z.object({
  username: z.string(),
  perfs: z.record(z.string(), z.unknown()).optional(),
  disabled: z.boolean().optional(),
})

const chessComStat = z.object({
  last: z.object({ rating: z.number() }),
  record: z.object({ win: z.number(), loss: z.number(), draw: z.number() }).optional(),
})
const chessComStats = z.record(z.string(), z.unknown())

export function lichessRating(data: unknown): OnlineRating {
  const user = lichessUser.parse(data)
  if (user.disabled) throw new RatingLookupError('That Lichess account is closed.')
  for (const speed of ['rapid', 'blitz', 'classical'] as const) {
    const perf = lichessPerf.safeParse(user.perfs?.[speed])
    if (perf.success && perf.data.games > 0) {
      return {
        site: 'lichess',
        username: user.username,
        speed,
        rating: Math.round(perf.data.rating),
        provisional: perf.data.prov === true,
      }
    }
  }
  throw new RatingLookupError(`${user.username} has no rapid, blitz or classical games on Lichess yet.`)
}

export function chessComRating(data: unknown, username: string): OnlineRating {
  const stats = chessComStats.parse(data)
  for (const speed of ['rapid', 'blitz'] as const) {
    const stat = chessComStat.safeParse(stats[`chess_${speed}`])
    const games =
      stat.success && stat.data.record
        ? stat.data.record.win + stat.data.record.loss + stat.data.record.draw
        : 0
    if (stat.success && games > 0) {
      return {
        site: 'chesscom',
        username,
        speed,
        rating: Math.round(stat.data.last.rating),
        provisional: false,
      }
    }
  }
  throw new RatingLookupError(`${username} has no rapid or blitz games on Chess.com yet.`)
}

const SITE_URLS: Readonly<Record<RatingSite, (username: string) => string>> = {
  lichess: (username) => `https://lichess.org/api/user/${encodeURIComponent(username)}`,
  chesscom: (username) =>
    `https://api.chess.com/pub/player/${encodeURIComponent(username.toLowerCase())}/stats`,
}

/** Reads the rating; every failure becomes a {@link RatingLookupError} with words a player can act on. */
export async function fetchOnlineRating(
  site: RatingSite,
  rawUsername: string,
  { fetcher = fetch, signal }: { fetcher?: typeof fetch; signal?: AbortSignal } = {},
): Promise<OnlineRating> {
  const name = RATING_SITE_NAMES[site]
  const username = rawUsername.trim()
  if (!USERNAME.test(username)) throw new RatingLookupError(`That doesn't look like a ${name} username.`)
  let response: Response
  try {
    response = await fetcher(SITE_URLS[site](username), { signal, headers: { accept: 'application/json' } })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new RatingLookupError(`Could not reach ${name}. Check your internet connection and try again.`)
  }
  if (response.status === 404) throw new RatingLookupError(`${name} has no player called ${username}.`)
  if (response.status === 429)
    throw new RatingLookupError(`${name} asked us to slow down. Wait a minute and try again.`)
  if (!response.ok) throw new RatingLookupError(`${name} answered with an error (HTTP ${response.status}).`)
  let data: unknown
  try {
    data = await response.json()
  } catch {
    throw new RatingLookupError(`${name} sent an answer we could not read.`)
  }
  try {
    return site === 'lichess' ? lichessRating(data) : chessComRating(data, username)
  } catch (error) {
    if (error instanceof RatingLookupError) throw error
    throw new RatingLookupError(`${name} sent an answer we could not read.`)
  }
}
