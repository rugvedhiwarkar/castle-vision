import { z } from 'zod'
import { mergeLists, type StoreMerge } from '@/lib/storage/merges'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import { THEME_KEYS } from '../themeFilter'
import { DEFAULT_GLICKO, ratePuzzleAttempt, type Glicko } from './glicko'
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
  cloud: true,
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

const roundId = (round: Round) => `${round.puzzleId}@${round.at}`
const newestRound = (progress: TrainerProgress) => progress.history[0]?.at ?? 0
const sameGlicko = (a: Glicko, b: Glicko) =>
  a.rating === b.rating && a.deviation === b.deviation && a.volatility === b.volatility

/**
 * The rating after puzzles solved on two devices: the device that solved the latest puzzle keeps its rating, and the
 * other device's puzzles since the last sync are rated on top of it in the order they were played. With no common past
 * (a first sign-in) the rating with more puzzles behind it stands alone, the account's on a tie: a new device's first
 * puzzle must not replace an established rating, and replaying a whole second history would count it twice.
 */
function mergedGlicko(
  base: TrainerProgress | undefined,
  local: TrainerProgress,
  remote: TrainerProgress,
): Glicko {
  if (sameGlicko(local.glicko, remote.glicko)) return local.glicko
  if (base && sameGlicko(local.glicko, base.glicko)) return remote.glicko
  if (base && sameGlicko(remote.glicko, base.glicko)) return local.glicko
  if (!base) return local.history.length > remote.history.length ? local.glicko : remote.glicko
  const [winner, other] = newestRound(remote) > newestRound(local) ? [remote, local] : [local, remote]
  const known = new Set([...winner.history, ...base.history].map(roundId))
  return other.history
    .filter((round) => !known.has(roundId(round)))
    .toSorted((a, b) => a.at - b.at)
    .reduce((glicko, round) => ratePuzzleAttempt(glicko, round.puzzleRating, round.solved), winner.glicko)
}

/** Puzzles solved on two devices all stay in the history, newest first. */
export const mergeProgress: StoreMerge<TrainerProgress> = ({ base, local, remote }) => ({
  glicko: mergedGlicko(base, local, remote),
  history: mergeLists({ base: base?.history, local: local.history, remote: remote.history }, roundId)
    .toSorted((a, b) => b.at - a.at)
    .slice(0, HISTORY_LIMIT),
})

export const trainerProgressStore = createPersistentStore({
  key: 'tactics.trainer.progress',
  cloud: true,
  version: 1,
  schema: progressSchema,
  fallback: { glicko: DEFAULT_GLICKO, history: [] },
  merge: mergeProgress,
})
