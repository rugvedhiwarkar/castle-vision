import { z } from 'zod'
import { mergeLists } from '@/lib/storage/merges'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import { isLegalLine, OPPONENTS, TERMINATIONS, type Game } from './game'
import { MAIA_RATING, MAIA_STYLE_IDS, PLAYER_RATING } from './maiaPlay'
import { remarksStateSchema } from './coach/remarks'

const color = z.enum(['white', 'black'])

/** The coach was called Prof. Murdoch until November 2026; games saved then say 'murdoch'. */
const opponentSchema = z.preprocess((value) => (value === 'murdoch' ? 'coach' : value), z.enum(OPPONENTS))
const rating = (range: { min: number; max: number }) => z.number().int().min(range.min).max(range.max)

export const COLOR_CHOICES = ['white', 'random', 'black'] as const
export type ColorChoice = (typeof COLOR_CHOICES)[number]

const settingsSchema = z.object({
  opponent: opponentSchema.catch('maia'),
  /** The coach's key moments are reworded by the player's AI (Gemini or Claude) when a key is set. */
  claudeCommentary: z.boolean().catch(true),
  maiaRating: rating(MAIA_RATING).catch(1200),
  playerRating: rating(PLAYER_RATING).catch(1200),
  color: z.enum(COLOR_CHOICES).catch('random'),
  style: z.enum(MAIA_STYLE_IDS).catch('human'),
})

export type PlaySettings = z.output<typeof settingsSchema>

export const DEFAULT_PLAY_SETTINGS: PlaySettings = {
  opponent: 'maia',
  claudeCommentary: true,
  maiaRating: 1200,
  playerRating: 1200,
  color: 'random',
  style: 'human',
}

export const playSettingsStore = createPersistentStore({
  key: 'play.settings',
  cloud: true,
  version: 1,
  schema: settingsSchema,
  fallback: DEFAULT_PLAY_SETTINGS,
})

const gameSchema = z
  .object({
    id: z.string().min(1),
    // Games from before there was a choice of opponent were all against Maia.
    opponent: opponentSchema.default('maia'),
    startedAt: z.number().int().nonnegative(),
    endedAt: z.number().int().nonnegative().nullable(),
    playerColor: color,
    maiaRating: rating(MAIA_RATING),
    playerRating: rating(PLAYER_RATING),
    style: z.enum(MAIA_STYLE_IDS),
    moves: z.array(z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/)),
    takebacks: z.number().int().nonnegative(),
    drawOfferedAt: z.number().int().nonnegative().nullable(),
    outcome: z.object({ winner: color.nullable(), termination: z.enum(TERMINATIONS) }).nullable(),
  })
  .refine((game) => isLegalLine(game.moves), {
    message: 'The move list is not a legal game',
  }) satisfies z.ZodType<Game>

/** The game in progress (or just finished, until a new one starts); survives reloads. */
export const currentGameStore = createPersistentStore({
  key: 'play.current',
  cloud: true,
  version: 1,
  schema: gameSchema.nullable(),
  fallback: null,
})

/** Oldest games beyond this are dropped; ~200 bytes of moves per game keeps this far under quota. */
export const HISTORY_LIMIT = 500

const finishedAt = (game: Game) => game.endedAt ?? game.startedAt

/** Finished games, newest first. */
export const gameHistoryStore = createPersistentStore({
  key: 'play.history',
  cloud: true,
  version: 1,
  schema: z.array(gameSchema),
  fallback: [],
  // Games finished on two devices are all kept.
  merge: (versions) =>
    mergeLists(versions, (game) => game.id)
      .toSorted((a, b) => finishedAt(b) - finishedAt(a))
      .slice(0, HISTORY_LIMIT),
})

/**
 * The coach's remarks on the current game; replaced when the next game starts. The key keeps
 * the coach's former name, so remarks saved before the rename still load.
 */
export const coachRemarksStore = createPersistentStore({
  key: 'play.murdochRemarks',
  cloud: true,
  version: 1,
  schema: remarksStateSchema,
  fallback: null,
})
