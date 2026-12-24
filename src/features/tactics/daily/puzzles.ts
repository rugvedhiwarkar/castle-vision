import { decodePool } from '../puzzlePool'
import type { Puzzle } from '../puzzle'

/**
 * The days' puzzles in order, from scripts/build-daily-puzzles.ts. A file of their own, so a shared link does not make
 * a newcomer download the whole puzzle pool, and a new pool does not change the days. Browsers keep it for good, so a
 * new list needs a new file name.
 */
const URL = `${import.meta.env.BASE_URL}data/daily-puzzles.v1.json`

let pending: Promise<readonly Puzzle[]> | undefined

/** Loaded once per session; a failed load is not kept, so a retry can succeed. */
export function loadDailyPuzzles(fetchImpl: typeof fetch = fetch): Promise<readonly Puzzle[]> {
  pending ??= fetchImpl(URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Failed to load the Daily Puzzle (HTTP ${response.status})`)
      return response.json() as Promise<unknown>
    })
    .then((data) => decodePool(data).puzzles)
    .catch((error: unknown) => {
      pending = undefined
      throw error
    })
  return pending
}
