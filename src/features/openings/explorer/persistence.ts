import { z } from 'zod'
import {
  RATING_GROUPS,
  SPEEDS,
  type ExplorerDatabase,
  type RatingGroup,
  type Speed,
} from '@/lib/lichess/explorer'
import { createPersistentStore } from '@/lib/storage/persistentStore'

export interface ExplorerSettings {
  database: ExplorerDatabase
  ratings: RatingGroup[]
  speeds: Speed[]
}

const settingsSchema = z.object({
  database: z.enum(['lichess', 'masters']),
  ratings: z.array(z.literal(RATING_GROUPS)).min(1),
  speeds: z.array(z.enum(SPEEDS)).min(1),
}) satisfies z.ZodType<ExplorerSettings>

/** Defaults to players around the owner's level (1000–1799) at the slower time controls. */
export const explorerSettingsStore = createPersistentStore({
  key: 'openings.explorer',
  cloud: true,
  version: 1,
  schema: settingsSchema,
  fallback: {
    database: 'lichess',
    ratings: [1000, 1200, 1400, 1600],
    speeds: ['blitz', 'rapid', 'classical'],
  },
})
