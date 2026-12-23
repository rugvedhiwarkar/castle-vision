import { z } from 'zod'
import { COLORS, SQUARES } from '@/lib/chess/square'
import { mergeLists, mergeRecords, type StoreMerge } from '@/lib/storage/merges'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import {
  DEFAULT_SETTINGS,
  DRILL_MODES,
  ROUND_LENGTHS,
  SCORING_RULES,
  SIDE_CHOICES,
  TARGET_FOCUSES,
} from './model'
import { PATH_STEP_IDS } from './path'
import { ATTEMPT_WINDOW, EMPTY_BOOK, type SquareBook } from './squareStats'
import { HISTORY_LIMIT } from './stats'

const roundLengthSchema = z.literal([...ROUND_LENGTHS])

const settingsSchema = z.object({
  mode: z.enum(DRILL_MODES),
  side: z.enum(SIDE_CHOICES),
  length: roundLengthSchema,
  survival: z.boolean(),
  focus: z.enum(TARGET_FOCUSES),
  showCoordinates: z.boolean(),
  speakAnswers: z.boolean(),
})

const roundResultSchema = z.object({
  id: z.string().min(1),
  mode: z.enum(DRILL_MODES),
  orientation: z.enum(COLORS),
  length: roundLengthSchema,
  survival: z.boolean(),
  focus: z.enum(TARGET_FOCUSES),
  showCoordinates: z.boolean(),
  startedAt: z.number().int().nonnegative(),
  finishedAt: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  mistakes: z.number().int().nonnegative(),
  scoring: z.enum(SCORING_RULES),
  step: z.enum(PATH_STEP_IDS).nullable(),
})

const squareRecordsSchema = z.partialRecord(
  z.enum(SQUARES),
  z.array(z.object({ ms: z.number().int().nonnegative(), correct: z.boolean() })).max(ATTEMPT_WINDOW),
)
const sidesSchema = z.object({ white: squareRecordsSchema, black: squareRecordsSchema })

const SETTINGS_VERSION = 3
const HISTORY_VERSION = 4

/** Every older version only lacks fields, so each gets its default and keeps what it has. */
export function migrateSettings(data: unknown, fromVersion: number): unknown {
  if (fromVersion >= SETTINGS_VERSION || typeof data !== 'object' || data === null) return undefined
  return { focus: 'all', speakAnswers: true, survival: false, ...data }
}

/** Old rounds stay in the history but are marked, as they were scored under the retry rules. */
export function migrateHistory(data: unknown, fromVersion: number): unknown {
  if (fromVersion >= HISTORY_VERSION || !Array.isArray(data)) return undefined
  return data.map((round: Record<string, unknown>) => ({
    focus: 'all',
    showCoordinates: false,
    scoring: 'retry',
    survival: false,
    step: null,
    ...round,
  }))
}

const SQUARE_BOOK_VERSION = 4

/** Each newer version only adds drills, which start out empty. */
export function migrateSquareBook(data: unknown, fromVersion: number): unknown {
  if (fromVersion >= SQUARE_BOOK_VERSION || typeof data !== 'object' || data === null) return undefined
  return { ...EMPTY_BOOK, ...data }
}

/**
 * Squares drilled on two devices merge square by square, per drill and side; a square drilled on both keeps this
 * device's recent attempts, as the two windows cannot be told apart in time.
 */
export const mergeSquareBook: StoreMerge<SquareBook> = ({ base, local, remote }) => {
  const merged = { ...local }
  for (const drill of Object.keys(local) as (keyof SquareBook)[]) {
    merged[drill] = {
      white: mergeRecords(
        { base: base?.[drill].white, local: local[drill].white, remote: remote[drill].white },
        (ours) => ours,
      ),
      black: mergeRecords(
        { base: base?.[drill].black, local: local[drill].black, remote: remote[drill].black },
        (ours) => ours,
      ),
    }
  }
  return merged
}

export const settingsStore = createPersistentStore({
  key: 'coordinates.settings',
  cloud: true,
  version: SETTINGS_VERSION,
  schema: settingsSchema,
  fallback: DEFAULT_SETTINGS,
  migrate: migrateSettings,
})

export const historyStore = createPersistentStore({
  key: 'coordinates.history',
  cloud: true,
  version: HISTORY_VERSION,
  schema: z.array(roundResultSchema),
  fallback: [],
  migrate: migrateHistory,
  // Rounds on two devices all count, newest first.
  merge: (versions) =>
    mergeLists(versions, (round) => round.id)
      .toSorted((a, b) => b.finishedAt - a.finishedAt)
      .slice(0, HISTORY_LIMIT),
})

/** The beginner-path steps the player has passed. */
export const pathStore = createPersistentStore({
  key: 'coordinates.path',
  cloud: true,
  version: 1,
  schema: z.array(z.enum(PATH_STEP_IDS)),
  fallback: [],
  // A step passed on either device stays passed.
  merge: (versions) => mergeLists(versions, (step) => step),
})

export const squareBookStore = createPersistentStore({
  key: 'coordinates.squares',
  cloud: true,
  version: SQUARE_BOOK_VERSION,
  schema: z.object({
    find: sidesSchema,
    hear: sidesSchema,
    name: sidesSchema,
    choice: sidesSchema,
    move: sidesSchema,
    write: sidesSchema,
    blind: sidesSchema,
  }),
  fallback: EMPTY_BOOK,
  migrate: migrateSquareBook,
  merge: mergeSquareBook,
})
