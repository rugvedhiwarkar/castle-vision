import { z } from 'zod'
import { createPersistentStore } from '@/lib/storage/persistentStore'

/** How many engine lines the panel can show. */
export const ENGINE_LINES = { min: 1, max: 5 } as const

const settingsSchema = z.object({
  /** Whether Stockfish runs while you analyse; off lets you think first. */
  engine: z.boolean().catch(true),
  lines: z.number().int().min(ENGINE_LINES.min).max(ENGINE_LINES.max).catch(3),
  /** Draw the engine's best move on the board. */
  arrow: z.boolean().catch(true),
})

export type AnalysisSettings = z.output<typeof settingsSchema>

export const DEFAULT_ANALYSIS_SETTINGS: AnalysisSettings = { engine: true, lines: 3, arrow: true }

export const analysisSettingsStore = createPersistentStore({
  key: 'analysis.settings',
  cloud: true,
  version: 1,
  schema: settingsSchema,
  fallback: DEFAULT_ANALYSIS_SETTINGS,
})
