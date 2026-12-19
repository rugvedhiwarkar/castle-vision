import { z } from 'zod'
import { countLimit, type ImportOptions, type ImportReport, type Speed } from './importOptions'
import type { ImportedGame, TimeClass } from './model'
import { GameImportError, gameFromPgn } from './pgnImport'

/**
 * Chess.com's published-data API: free, no sign-in, readable from the browser. Games are
 * kept in one archive per month, so the newest months are read until enough games are found.
 * Its archive holds live and daily games only: games against Chess.com's computer bots are
 * never in it, so there is nothing for the bot filter to remove here.
 * https://www.chess.com/news/view/published-data-api
 */

const API = 'https://api.chess.com/pub/player'

const archivesSchema = z.object({ archives: z.array(z.string()) })

const gameSchema = z.object({
  url: z.string(),
  pgn: z.string().optional(),
  uuid: z.string(),
  end_time: z.number(),
  time_class: z.string(),
  rules: z.string(),
  rated: z.boolean().optional(),
})

const monthSchema = z.object({ games: z.array(z.unknown()) })

type ChessComGame = z.output<typeof gameSchema>

const TIME_CLASSES: Readonly<Record<string, Speed>> = {
  bullet: 'bullet',
  blitz: 'blitz',
  rapid: 'rapid',
  daily: 'daily',
}

export interface ChessComFetch {
  fetcher?: typeof fetch
  signal?: AbortSignal
  /** Called after each month is read, with the games kept so far. */
  onProgress?: (found: number) => void
}

async function getJson(url: string, { fetcher = fetch, signal }: ChessComFetch): Promise<unknown> {
  let response: Response
  try {
    response = await fetcher(url, { signal, headers: { accept: 'application/json' } })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new GameImportError('Could not reach Chess.com. Check your internet connection and try again.')
  }
  if (response.status === 404) throw new GameImportError('Chess.com has no player with that username.')
  if (response.status === 429) {
    throw new GameImportError('Chess.com asked us to slow down. Wait a minute and try again.')
  }
  if (!response.ok) throw new GameImportError(`Chess.com answered with an error (HTTP ${response.status}).`)
  return response.json()
}

/** Whether a Chess.com game matches the options: standard chess, a chosen speed, rated if asked. */
export function chessComMatches(game: ChessComGame, options: ImportOptions): boolean {
  const speed = TIME_CLASSES[game.time_class]
  return (
    game.rules === 'chess' &&
    game.pgn !== undefined &&
    speed !== undefined &&
    options.speeds.includes(speed) &&
    (!options.ratedOnly || game.rated === true)
  )
}

/**
 * The newest games of `username` that match `options`, newest first. Games whose PGN
 * cannot be replayed are skipped and counted.
 */
export async function fetchChessComGames(
  username: string,
  options: ImportOptions,
  fetchOptions: ChessComFetch = {},
): Promise<{ games: ImportedGame[]; report: ImportReport }> {
  const name = username.trim().toLowerCase()
  if (!/^[a-z0-9_-]{2,40}$/.test(name)) throw new GameImportError('That is not a valid Chess.com username.')
  const limit = countLimit(options.count)

  const parsedArchives = archivesSchema.safeParse(
    await getJson(`${API}/${encodeURIComponent(name)}/games/archives`, fetchOptions),
  )
  if (!parsedArchives.success) throw new GameImportError('Chess.com sent an unexpected answer.')
  const months = parsedArchives.data.archives.toReversed()

  const games: ImportedGame[] = []
  const report: ImportReport = { kept: 0, filtered: 0, unreadable: 0 }
  for (const month of months) {
    if (games.length >= limit) break
    // Months are read newest first and only until enough games are found.
    // oxlint-disable-next-line no-await-in-loop
    const parsedMonth = monthSchema.safeParse(await getJson(month, fetchOptions))
    if (!parsedMonth.success) continue
    const monthGames = parsedMonth.data.games
      .flatMap((raw) => {
        const parsed = gameSchema.safeParse(raw)
        return parsed.success ? [parsed.data] : []
      })
      .toSorted((a, b) => b.end_time - a.end_time)
    for (const game of monthGames) {
      if (games.length >= limit) break
      if (!chessComMatches(game, options)) {
        report.filtered += 1
        continue
      }
      try {
        games.push(
          gameFromPgn(game.pgn ?? '', {
            source: 'chesscom',
            id: `chesscom:${game.uuid}`,
            url: game.url,
            ownerNames: [name],
            timeClass: (TIME_CLASSES[game.time_class] ?? 'unknown') satisfies TimeClass,
          }),
        )
        report.kept += 1
      } catch {
        report.unreadable += 1
      }
    }
    fetchOptions.onProgress?.(games.length)
  }
  return { games, report }
}
