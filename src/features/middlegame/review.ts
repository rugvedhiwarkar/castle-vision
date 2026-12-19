import type { Puzzle } from '@/features/tactics/puzzle'
import { pick, shuffle, type Rng } from '@/lib/random'
import type { IdeaExercise, IdeaExercisePool } from './exercises'
import { isMotifId } from './motifs'
import { reservePuzzles, type PuzzleSets } from './puzzleSets'

/**
 * The review of the course's motif cards (docs/plans/middlegame-course.md, "Review"): each due
 * card brings a fresh puzzle or position of its kind, mixed with the others and without its name,
 * since the name would give the answer away.
 */

export type ReviewItem =
  | { kind: 'puzzle'; card: string; puzzle: Puzzle }
  | { kind: 'exercise'; card: string; exercise: IdeaExercise }

export const reviewItemId = (item: ReviewItem): string =>
  item.kind === 'puzzle' ? item.puzzle.id : item.exercise.id

/** One of `options`, unseen if there is one; seen ones come back only when nothing else is left. */
function freshest<T extends { id: string }>(options: readonly T[], seen: ReadonlySet<string>, rng: Rng) {
  const unseen = options.filter((option) => !seen.has(option.id))
  const from = unseen.length > 0 ? unseen : options
  return from.length > 0 ? pick(from, rng) : undefined
}

/** A review item for `card`, or null when the course has nothing for it yet. */
export function reviewItemFor(
  card: string,
  sets: PuzzleSets,
  pool: IdeaExercisePool,
  seen: ReadonlySet<string>,
  rng: Rng,
): ReviewItem | null {
  if (isMotifId(card)) {
    const puzzle = freshest(reservePuzzles(sets.get(card) ?? []), seen, rng)
    return puzzle ? { kind: 'puzzle', card, puzzle } : null
  }
  const exercise = freshest(
    pool.exercises.filter((candidate) => candidate.card === card),
    seen,
    rng,
  )
  return exercise ? { kind: 'exercise', card, exercise } : null
}

/** One fresh item per due card, in random order so that nothing gives its motif away. */
export function reviewQueue(
  dueCards: readonly string[],
  sets: PuzzleSets,
  pool: IdeaExercisePool,
  seen: ReadonlySet<string>,
  rng: Rng,
): ReviewItem[] {
  return shuffle(
    dueCards.flatMap((card) => {
      const item = reviewItemFor(card, sets, pool, seen, rng)
      return item ? [item] : []
    }),
    rng,
  )
}
