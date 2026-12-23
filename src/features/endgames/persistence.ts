import { z } from 'zod'
import { mergeRecords, type Versions } from '@/lib/storage/merges'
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

/** How far the player is with one rule or ending: done once a play-out of it was solved. */
export const practiceStatus = (results: EndingResults | undefined): 'done' | 'started' | 'new' =>
  !results ? 'new' : results.solved > 0 ? 'done' : 'started'

const NO_RESULTS: EndingResults = { played: 0, solved: 0, clean: 0, lastPlayed: 0 }

/**
 * Play-outs finished on two devices add up: each count gains what each side added since their last sync. With no
 * common past (a first sign-in's Combine both) the larger count stands, so nothing is counted twice.
 */
export const mergeResults = (
  versions: Versions<Readonly<Record<string, EndingResults>>>,
): Record<string, EndingResults> =>
  mergeRecords(versions, (local, remote, base) => {
    const since = base ?? (versions.base ? NO_RESULTS : undefined)
    const count = (field: 'played' | 'solved' | 'clean') =>
      since ? Math.max(0, local[field] + remote[field] - since[field]) : Math.max(local[field], remote[field])
    return {
      played: count('played'),
      solved: count('solved'),
      clean: count('clean'),
      lastPlayed: Math.max(local.lastPlayed, remote.lastPlayed),
    }
  })

export const endgameResultsStore = createPersistentStore({
  key: 'endgames.results',
  cloud: true,
  version: 1,
  schema: playoutResultsSchema,
  fallback: {},
  merge: mergeResults,
})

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
