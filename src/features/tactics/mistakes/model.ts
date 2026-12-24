/**
 * Blunder puzzles: every puzzle missed anywhere (rated puzzles, Puzzle Storm, the Daily Puzzle), and every
 * puzzle made from a mistake in the owner's games, waits here until it is solved cleanly in review. A failed review counts as another miss and sends
 * the puzzle to the back of the queue, so it comes round again later rather than at once.
 */

export type MissSource = 'puzzles' | 'storm' | 'daily' | 'games'

export interface Miss {
  puzzleId: string
  at: number
  source: MissSource
}

export interface Review {
  puzzleId: string
  at: number
  solved: boolean
}

export interface PendingMistake {
  puzzleId: string
  /** Most recent miss, review failures included. */
  lastMissAt: number
  misses: number
  sources: readonly MissSource[]
}

/**
 * Misses from rated puzzle history, storm runs (each dated by when its run ended) and the
 * owner's games: a puzzle made from a game counts as missed when it was made. `daily` holds the Daily Puzzles missed.
 */
export function collectMisses(
  rounds: readonly { puzzleId: string; at: number; solved: boolean }[],
  runs: readonly { at: number; missed: readonly string[] }[],
  gamePuzzles: readonly { id: string; createdAt: number }[] = [],
  daily: readonly { puzzleId: string; at: number }[] = [],
): Miss[] {
  const misses: Miss[] = []
  for (const round of rounds) {
    if (!round.solved) misses.push({ puzzleId: round.puzzleId, at: round.at, source: 'puzzles' })
  }
  for (const run of runs) {
    for (const puzzleId of run.missed) misses.push({ puzzleId, at: run.at, source: 'storm' })
  }
  for (const puzzle of gamePuzzles)
    misses.push({ puzzleId: puzzle.id, at: puzzle.createdAt, source: 'games' })
  for (const { puzzleId, at } of daily) misses.push({ puzzleId, at, source: 'daily' })
  return misses
}

/** Puzzles still to be fixed, the longest-waiting first. */
export function pendingMistakes(misses: readonly Miss[], reviews: readonly Review[]): PendingMistake[] {
  const byPuzzle = new Map<string, { lastMissAt: number; misses: number; sources: Set<MissSource> }>()
  const note = (puzzleId: string, at: number, source: MissSource | null) => {
    const entry = byPuzzle.get(puzzleId) ?? { lastMissAt: 0, misses: 0, sources: new Set<MissSource>() }
    entry.lastMissAt = Math.max(entry.lastMissAt, at)
    entry.misses += 1
    if (source) entry.sources.add(source)
    byPuzzle.set(puzzleId, entry)
  }
  for (const miss of misses) note(miss.puzzleId, miss.at, miss.source)
  for (const review of reviews)
    if (!review.solved && byPuzzle.has(review.puzzleId)) note(review.puzzleId, review.at, null)

  const lastFix = new Map<string, number>()
  for (const review of reviews) {
    if (review.solved) lastFix.set(review.puzzleId, Math.max(lastFix.get(review.puzzleId) ?? 0, review.at))
  }

  const pending: PendingMistake[] = []
  for (const [puzzleId, entry] of byPuzzle) {
    if ((lastFix.get(puzzleId) ?? Number.NEGATIVE_INFINITY) > entry.lastMissAt) continue
    pending.push({
      puzzleId,
      lastMissAt: entry.lastMissAt,
      misses: entry.misses,
      sources: [...entry.sources],
    })
  }
  return pending.toSorted((a, b) => a.lastMissAt - b.lastMissAt || a.puzzleId.localeCompare(b.puzzleId))
}
