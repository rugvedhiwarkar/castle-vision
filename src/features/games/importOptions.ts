import type { TimeClass } from './model'

/**
 * What to fetch from a chess site: how many games, which speeds, and which kinds of
 * opponent. Shared by every importer so the choices mean the same everywhere.
 */

export const IMPORT_SITES = ['chesscom', 'lichess'] as const
export type ImportSite = (typeof IMPORT_SITES)[number]

export const SITE_NAMES: Readonly<Record<ImportSite, string>> = { chesscom: 'Chess.com', lichess: 'Lichess' }

/** Speeds a site game can have (PGN-only games may also be `unknown`). */
export const SPEEDS = [
  'bullet',
  'blitz',
  'rapid',
  'classical',
  'daily',
] as const satisfies readonly TimeClass[]
export type Speed = (typeof SPEEDS)[number]

export const GAME_COUNTS = [25, 50, 100, 250, 500, 'all'] as const
export type GameCount = (typeof GAME_COUNTS)[number]

export interface ImportOptions {
  /** The newest games to keep, after filtering; `all` reads the whole history. */
  count: GameCount
  speeds: readonly Speed[]
  ratedOnly: boolean
  /** Leave out games against bot accounts and the site's own computer. */
  skipBots: boolean
}

export const DEFAULT_IMPORT_OPTIONS: ImportOptions = {
  count: 50,
  speeds: ['blitz', 'rapid', 'classical', 'daily'],
  ratedOnly: false,
  skipBots: true,
}

/** The number of games a count allows; unlimited for `all`. */
export const countLimit = (count: GameCount): number => (count === 'all' ? Number.POSITIVE_INFINITY : count)

/** What an importer did with what it read, for the summary after a fetch. */
export interface ImportReport {
  /** Games read that matched the options. */
  kept: number
  /** Games left out by the options (speed, rated, bots, variants). */
  filtered: number
  /** Games that matched but could not be replayed. */
  unreadable: number
}
