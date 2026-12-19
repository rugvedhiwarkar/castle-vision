import { z } from 'zod'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import { THEME_KEYS } from '../themeFilter'
import { DEFAULT_GLICKO } from './glicko'
import { DIFFICULTIES, PLAY_AS } from './selection'

const difficultyIds = DIFFICULTIES.map((option) => option.id) as [
  (typeof DIFFICULTIES)[number]['id'],
  ...(typeof DIFFICULTIES)[number]['id'][],
]

/**
 * Puzzle choices, remembered between visits. `themes` and `match` are the theme menu's
 * multi-selection being assembled; the trainer itself takes its themes from the URL.
 */
const settingsSchema = z.object({
  themes: z
    .array(z.string())
    .transform((themes) => themes.filter((theme) => THEME_KEYS.has(theme)))
    .catch([]),
  match: z.enum(['any', 'all']).catch('any'),
  difficulty: z.enum(difficultyIds).catch('normal'),
  playAs: z.enum(PLAY_AS).catch('random'),
  /** Theme menu mode: pick one theme and go, or assemble several. */
  multiSelect: z.boolean().catch(false),
})

export type TrainerSettings = z.output<typeof settingsSchema>

export const trainerSettingsStore = createPersistentStore({
  key: 'tactics.trainer.settings',
  version: 1,
  schema: settingsSchema,
  fallback: { themes: [], match: 'any', difficulty: 'normal', playAs: 'random', multiSelect: false },
})

const glickoSchema = z.object({
  rating: z.number().min(0).max(4000),
  deviation: z.number().positive(),
  volatility: z.number().positive(),
})

const roundSchema = z.object({
  puzzleId: z.string().min(1),
  at: z.number().int().nonnegative(),
  solved: z.boolean(),
  puzzleRating: z.number().int(),
  /** The player's rating after this puzzle. */
  rating: z.number(),
  ms: z.number().int().nonnegative(),
})

export type Round = z.output<typeof roundSchema>

/** Rounds kept for history and to avoid repeats; older ones fall off. */
export const HISTORY_LIMIT = 3000

const progressSchema = z.object({
  glicko: glickoSchema,
  /** Newest first. */
  history: z.array(roundSchema).max(HISTORY_LIMIT),
})

export type TrainerProgress = z.output<typeof progressSchema>

export const trainerProgressStore = createPersistentStore({
  key: 'tactics.trainer.progress',
  version: 1,
  schema: progressSchema,
  fallback: { glicko: DEFAULT_GLICKO, history: [] },
})
