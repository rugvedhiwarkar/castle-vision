import { useSyncExternalStore } from 'react'
import { z } from 'zod'
import { coachAnswersStore } from '@/features/coach/persistence'
import { mergeLists, mergeRecords } from '@/lib/storage/merges'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import {
  createRecordStore,
  indexedDbBackend,
  memoryBackend,
  type RecordBackend,
  type RecordSnapshot,
} from '@/lib/storage/recordStore'
import { DEFAULT_IMPORT_OPTIONS, GAME_COUNTS, IMPORT_SITES, SPEEDS } from './importOptions'
import { MAX_GAMES_WITH_LINES, MAX_SIDE_MOVES, UCI_MOVE, withoutGames } from './sideLines'
import { gameSchema, type Game, type ImportedGame } from './model'
import { ownPuzzlesStore } from './puzzles/store'
import { puzzlesOfGames } from './selection'

let backend: RecordBackend | null = null

/** IndexedDB when the browser has it; otherwise games last as long as the tab. */
const gamesBackend = (): RecordBackend =>
  (backend ??= typeof indexedDB === 'undefined' ? memoryBackend() : indexedDbBackend('games'))

/** Every imported game, newest first. */
export const gamesStore = createRecordStore({
  name: 'games',
  cloud: true,
  version: 1,
  schema: gameSchema,
  id: (game) => game.id,
  order: (a, b) => b.playedAt - a.playedAt || b.importedAt - a.importedAt,
  backend: gamesBackend,
})

export const useGames = (): RecordSnapshot<Game> =>
  useSyncExternalStore(gamesStore.subscribe, gamesStore.get, gamesStore.get)

/**
 * The imported games that are not stored yet, ready to store. Re-imports never overwrite
 * analysis. Whether to analyse them is always the caller's explicit choice: analysis keeps
 * the processor busy for a long time, so nothing queues it by default.
 */
export function newGames(
  imported: readonly ImportedGame[],
  isKnown: (id: string) => boolean,
  now: number,
  analyse: boolean,
): Game[] {
  const seen = new Set<string>()
  return imported.flatMap((game) => {
    if (isKnown(game.id) || seen.has(game.id)) return []
    seen.add(game.id)
    return [{ ...game, importedAt: now, analysis: null, puzzlesFoundAt: null, analysisWanted: analyse }]
  })
}

/** Stores the games not imported before, queued for analysis or not; returns how many were new. */
export async function importGames(
  imported: readonly ImportedGame[],
  now: number,
  analyse: boolean,
): Promise<number> {
  await gamesStore.load()
  const added = newGames(imported, (id) => gamesStore.find(id) !== undefined, now, analyse)
  await gamesStore.put(added)
  return added.length
}

/** Queues games for analysis (those already queued or analysed are left as they are). */
export async function queueAnalysis(ids: readonly string[]): Promise<void> {
  await gamesStore.load()
  await Promise.all(
    ids.map((id) =>
      gamesStore.update(id, (game) => (game.analysisWanted ? game : { ...game, analysisWanted: true })),
    ),
  )
}

/**
 * Stores a game (if it is new) and queues it for analysis, for a review the player asked
 * for. Being the most recently played, it is analysed before anything else waiting.
 */
export async function queueForReview(game: ImportedGame, now: number): Promise<void> {
  await importGames([game], now, true)
  await queueAnalysis([game.id])
}

/**
 * Takes games off the analysis queue. What has been analysed so far is kept, so analysing
 * them later carries on where it stopped.
 */
export async function holdAnalysis(ids: readonly string[]): Promise<void> {
  await gamesStore.load()
  await Promise.all(
    ids.map((id) =>
      gamesStore.update(id, (game) => (game.analysisWanted ? { ...game, analysisWanted: false } : game)),
    ),
  )
}

/**
 * Throws away the analysis of games and queues them again, for games analysed before the
 * analyser kept what the review now needs (the second-best move).
 */
export async function reanalyse(ids: readonly string[]): Promise<void> {
  await gamesStore.load()
  await Promise.all(
    ids.map((id) => gamesStore.update(id, (game) => ({ ...game, analysis: null, analysisWanted: true }))),
  )
}

/** Deleted games remembered, so the automatic import of games against Maia does not bring them back. */
const DELETED_LIMIT = 5000

export const deletedGamesStore = createPersistentStore({
  key: 'games.deleted',
  cloud: true,
  version: 1,
  schema: z.array(z.string()).max(DELETED_LIMIT),
  fallback: [],
  // A game deleted on either device stays deleted.
  merge: (versions) => mergeLists(versions, (id) => id).slice(0, DELETED_LIMIT),
})

/** The player's own side lines in game reviews (see ./sideLines), kept per game. */
export const sideLinesStore = createPersistentStore({
  key: 'games.sideLines',
  cloud: true,
  version: 1,
  schema: z
    .array(
      z.object({
        gameId: z.string().min(1).max(200),
        lines: z.record(
          z.string().regex(/^\d+$/),
          z.array(z.string().regex(UCI_MOVE)).min(1).max(MAX_SIDE_MOVES),
        ),
      }),
    )
    .max(MAX_GAMES_WITH_LINES),
  fallback: [],
  // Lines merge game by game, then line by line; a line changed on both devices keeps this device's moves.
  merge: (versions) =>
    mergeLists(
      versions,
      (game) => game.gameId,
      (local, remote, base) => ({
        gameId: local.gameId,
        lines: mergeRecords({ base: base?.lines, local: local.lines, remote: remote.lines }, (ours) => ours),
      }),
    )
      .filter((game) => Object.keys(game.lines).length > 0)
      .slice(0, MAX_GAMES_WITH_LINES),
})

/**
 * Deletes games with their analysis, and the puzzles made from them except those in
 * `keepPuzzles` (puzzles a Woodpecker set still uses). Stats, insights and the training
 * plan are read from the games, so they follow at once.
 */
export async function deleteGames(ids: readonly string[], keepPuzzles: ReadonlySet<string>): Promise<void> {
  if (ids.length === 0) return
  await Promise.all([gamesStore.load(), ownPuzzlesStore.load()])
  const gameIds = new Set(ids)
  const puzzleIds = puzzlesOfGames(ownPuzzlesStore.get().records, gameIds, keepPuzzles)
  deletedGamesStore.set((current) => [...new Set([...ids, ...current])].slice(0, DELETED_LIMIT))
  sideLinesStore.set((current) => withoutGames(current, gameIds))
  coachAnswersStore.set((current) =>
    Object.fromEntries(Object.entries(current).filter(([gameId]) => !gameIds.has(gameId))),
  )
  await Promise.all([
    ...ids.map((id) => gamesStore.remove(id)),
    ...puzzleIds.map((id) => ownPuzzlesStore.remove(id)),
  ])
}

/** Whether a game's analysis predates the second-best move, which great moves need. */
export const needsReanalysis = (game: Pick<Game, 'analysis'>): boolean =>
  game.analysis?.positions.some((position) => position !== null && position.second === undefined) ?? false

const settingsSchema = z.object({
  chessComUsername: z.string().max(40).catch(''),
  lichessUsername: z.string().max(40).catch(''),
  site: z.enum(IMPORT_SITES).catch('chesscom'),
  count: z.union(GAME_COUNTS.map((count) => z.literal(count))).catch(DEFAULT_IMPORT_OPTIONS.count),
  speeds: z.array(z.enum(SPEEDS)).catch([...DEFAULT_IMPORT_OPTIONS.speeds]),
  ratedOnly: z.boolean().catch(DEFAULT_IMPORT_OPTIONS.ratedOnly),
  skipBots: z.boolean().catch(DEFAULT_IMPORT_OPTIONS.skipBots),
  /** Whether imported games join the analysis queue straight away. */
  /** Analysing later is the default: games are queued only when the player asks. */
  analyseNow: z.boolean().catch(false),
})

export type GamesSettings = z.output<typeof settingsSchema>

/** Every field falls back on its own, so settings saved before a field existed keep the rest. */
export const gamesSettingsStore = createPersistentStore({
  key: 'games.settings',
  cloud: true,
  version: 1,
  schema: settingsSchema,
  fallback: {
    chessComUsername: '',
    lichessUsername: '',
    site: 'chesscom',
    count: DEFAULT_IMPORT_OPTIONS.count,
    speeds: [...DEFAULT_IMPORT_OPTIONS.speeds],
    ratedOnly: DEFAULT_IMPORT_OPTIONS.ratedOnly,
    skipBots: DEFAULT_IMPORT_OPTIONS.skipBots,
    analyseNow: false,
  },
})
