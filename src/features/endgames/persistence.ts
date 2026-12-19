import { z } from 'zod'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import type { Grade } from './playout/judge'

/** Play-out results per ending, for the practice page (and later the course's review). */
export interface EndingResults {
  played: number
  solved: number
  clean: number
  /** When the ending was last finished (ms since the epoch). */
  lastPlayed: number
}

const resultsSchema = z.object({
  played: z.number().int().nonnegative(),
  solved: z.number().int().nonnegative(),
  clean: z.number().int().nonnegative(),
  lastPlayed: z.number().nonnegative(),
}) satisfies z.ZodType<EndingResults>

/** Results by id; the opening principles' play-outs keep theirs in the same shape. */
export const playoutResultsSchema = z.record(z.string(), resultsSchema)

export const endgameResultsStore = createPersistentStore({
  key: 'endgames.results',
  version: 1,
  schema: playoutResultsSchema,
  fallback: {},
})

const NO_RESULTS: EndingResults = { played: 0, solved: 0, clean: 0, lastPlayed: 0 }

/** `results` with one finished play-out of `endingId` added. Solved counts Clean ones too. */
export function recordResult(
  results: Readonly<Record<string, EndingResults>>,
  endingId: string,
  grade: Grade,
  at: number,
): Record<string, EndingResults> {
  const previous = results[endingId] ?? NO_RESULTS
  return {
    ...results,
    [endingId]: {
      played: previous.played + 1,
      solved: previous.solved + (grade === 'missed' ? 0 : 1),
      clean: previous.clean + (grade === 'clean' ? 1 : 0),
      lastPlayed: at,
    },
  }
}
