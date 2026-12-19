import { z } from 'zod'
import { countLimit, type ImportOptions, type ImportReport, type Speed } from './importOptions'
import type { ImportedGame } from './model'
import { GameImportError, gameFromPgn } from './pgnImport'

/**
 * Lichess's game export: free, no sign-in, readable from the browser. Games arrive newest
 * first as a stream of JSON lines, so reading stops as soon as enough have been kept.
 * Speed and rated are filtered by Lichess; bots, the Lichess computer and variants here.
 * https://lichess.org/api#tag/Games/operation/apiGamesUser
 */

const API = 'https://lichess.org/api/games/user'

const playerSchema = z.object({
  user: z.object({ name: z.string(), title: z.string().optional() }).optional(),
  /** Set when the player is the Lichess computer. */
  aiLevel: z.number().optional(),
})

const gameSchema = z.object({
  id: z.string(),
  rated: z.boolean(),
  variant: z.string(),
  speed: z.string(),
  players: z.object({ white: playerSchema, black: playerSchema }),
  pgn: z.string().optional(),
})

type LichessGame = z.output<typeof gameSchema>

const SPEEDS: Readonly<Record<string, Speed>> = {
  ultraBullet: 'bullet',
  bullet: 'bullet',
  blitz: 'blitz',
  rapid: 'rapid',
  classical: 'classical',
  correspondence: 'daily',
}

/** Lichess's names for each speed the app knows. */
const PERF_TYPES: Readonly<Record<Speed, readonly string[]>> = {
  bullet: ['ultraBullet', 'bullet'],
  blitz: ['blitz'],
  rapid: ['rapid'],
  classical: ['classical'],
  daily: ['correspondence'],
}

const isComputer = (player: z.output<typeof playerSchema>): boolean =>
  player.aiLevel !== undefined || player.user?.title === 'BOT'

/** Whether a Lichess game matches the options: standard chess, a chosen speed, rated and human if asked. */
export function lichessMatches(game: LichessGame, options: ImportOptions): boolean {
  const speed = SPEEDS[game.speed]
  return (
    game.variant === 'standard' &&
    game.pgn !== undefined &&
    speed !== undefined &&
    options.speeds.includes(speed) &&
    (!options.ratedOnly || game.rated) &&
    (!options.skipBots || (!isComputer(game.players.white) && !isComputer(game.players.black)))
  )
}

/** The request for `username`'s games, filtered by Lichess as far as it can. */
export function exportUrl(username: string, options: ImportOptions): string {
  const params = new URLSearchParams({
    pgnInJson: 'true',
    clocks: 'true',
    perfType: options.speeds.flatMap((speed) => PERF_TYPES[speed]).join(','),
  })
  if (options.ratedOnly) params.set('rated', 'true')
  return `${API}/${encodeURIComponent(username)}?${params}`
}

/** Splits a stream of JSON lines into lines, however the chunks fall. */
export async function* lines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      // Chunks arrive in order; reading them one at a time is inherent.
      // oxlint-disable-next-line no-await-in-loop
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const parts = buffer.split('\n')
      buffer = parts.pop() ?? ''
      for (const part of parts) if (part.trim()) yield part
    }
    buffer += decoder.decode()
    if (buffer.trim()) yield buffer
  } finally {
    reader.releaseLock()
  }
}

export interface LichessFetch {
  fetcher?: typeof fetch
  signal?: AbortSignal
  /** Called every few games with the number kept so far. */
  onProgress?: (found: number) => void
}

/** Games between progress reports. */
const PROGRESS_EVERY = 10

/**
 * The newest games of `username` that match `options`, newest first. Games whose PGN
 * cannot be replayed are skipped and counted.
 */
export async function fetchLichessGames(
  username: string,
  options: ImportOptions,
  { fetcher = fetch, signal, onProgress }: LichessFetch = {},
): Promise<{ games: ImportedGame[]; report: ImportReport }> {
  const name = username.trim()
  if (!/^[\w-]{2,30}$/.test(name)) throw new GameImportError('That is not a valid Lichess username.')
  if (options.speeds.length === 0) throw new GameImportError('Choose at least one speed.')
  const limit = countLimit(options.count)
  const stop = new AbortController()
  const abort = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal

  let response: Response
  try {
    response = await fetcher(exportUrl(name, options), {
      signal: abort,
      headers: { accept: 'application/x-ndjson' },
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new GameImportError('Could not reach Lichess. Check your internet connection and try again.')
  }
  if (response.status === 404) throw new GameImportError('Lichess has no player with that username.')
  if (response.status === 429) {
    throw new GameImportError('Lichess asked us to slow down. Wait a minute and try again.')
  }
  if (!response.ok || !response.body) {
    throw new GameImportError(`Lichess answered with an error (HTTP ${response.status}).`)
  }

  const games: ImportedGame[] = []
  const report: ImportReport = { kept: 0, filtered: 0, unreadable: 0 }
  try {
    for await (const line of lines(response.body)) {
      let parsed
      try {
        parsed = gameSchema.safeParse(JSON.parse(line))
      } catch {
        report.unreadable += 1
        continue
      }
      if (!parsed.success || !lichessMatches(parsed.data, options)) {
        report.filtered += 1
        continue
      }
      const game = parsed.data
      try {
        games.push(
          gameFromPgn(game.pgn ?? '', {
            source: 'lichess',
            id: `lichess:${game.id}`,
            url: `https://lichess.org/${game.id}`,
            ownerNames: [name],
            timeClass: SPEEDS[game.speed] ?? 'unknown',
          }),
        )
        report.kept += 1
      } catch {
        report.unreadable += 1
      }
      if (games.length % PROGRESS_EVERY === 0) onProgress?.(games.length)
      if (games.length >= limit) break
    }
  } catch (error) {
    if (signal?.aborted) throw error
    if (games.length === 0) throw new GameImportError('The download from Lichess was interrupted. Try again.')
  } finally {
    // Enough games: stop the rest of the download.
    stop.abort()
  }
  onProgress?.(games.length)
  return { games, report }
}
