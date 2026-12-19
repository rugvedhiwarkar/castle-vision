/**
 * Choosing flipped-puzzle defence exercises for the course Middlegame: Foundation
 * (docs/plans/middlegame-course.md, "Judging"): the position before a puzzle's blunder, for the
 * side about to make it. Pure; the script supplies Stockfish's scores.
 */

export interface FlippedCandidate {
  danger: string
  id: string
  fen: string
  /** The blunder, then the puzzle's solution (UCI). */
  moves: string
  rating: number
}

/** The blunder must lose at least this against the best move. */
export const MIN_BLUNDER_CP = 200
/** The position must still be playable for the defender, and not simply won. */
export const MIN_BEST_CP = -150
export const MAX_BEST_CP = 500
/** What counts as a safe move: within half a pawn of the best. */
export const SAFE_CP = 50
/** At most this share of the legal moves may be safe, or there is nothing to find. */
export const MAX_SAFE_SHARE = 0.4
/** Exercises kept per kind of danger. */
export const PER_DANGER = 40

export interface FlippedChoice {
  puzzle: FlippedCandidate
  loss: number
  safe: number
}

/** Why a candidate works as an exercise, or null when it doesn't. */
export function judgeFlipped(
  puzzle: FlippedCandidate,
  scores: Readonly<Record<string, number>>,
): FlippedChoice | null {
  const values = Object.values(scores)
  const blunder = scores[puzzle.moves.split(' ')[0] ?? '']
  if (values.length === 0 || blunder === undefined) return null
  const best = Math.max(...values)
  if (best < MIN_BEST_CP || best > MAX_BEST_CP) return null
  const loss = best - blunder
  if (loss < MIN_BLUNDER_CP) return null
  const safe = values.filter((score) => best - score <= SAFE_CP).length
  if (safe > Math.max(1, values.length * MAX_SAFE_SHARE)) return null
  return { puzzle, loss, safe }
}

/** The exercises kept per danger, spread over the ratings and ordered easy to hard. */
export function chooseFlipped(
  candidates: readonly FlippedCandidate[],
  scoresOf: (fen: string) => Readonly<Record<string, number>>,
  perDanger = PER_DANGER,
): Map<string, FlippedChoice[]> {
  const byDanger = new Map<string, FlippedChoice[]>()
  for (const puzzle of candidates) {
    const choice = judgeFlipped(puzzle, scoresOf(puzzle.fen))
    if (!choice) continue
    const group = byDanger.get(puzzle.danger)
    if (group) group.push(choice)
    else byDanger.set(puzzle.danger, [choice])
  }
  return new Map(
    [...byDanger].map(([danger, group]) => {
      const sorted = group.toSorted(
        (a, b) => a.puzzle.rating - b.puzzle.rating || a.puzzle.id.localeCompare(b.puzzle.id),
      )
      const step = Math.max(1, sorted.length / perDanger)
      const kept = Array.from(
        { length: Math.min(perDanger, sorted.length) },
        (_, index) => sorted[Math.floor(index * step)],
      ).flatMap((choice) => (choice ? [choice] : []))
      return [danger, kept]
    }),
  )
}
