import type { OwnPuzzle } from '@/features/games/puzzles/model'
import type { Miss } from '@/features/tactics/mistakes/model'
import type { PuzzleLookup } from '@/features/tactics/puzzleLookup'
import type { PoolPuzzleRef } from './model'

export const MISTAKE_CATEGORIES = ['missed-puzzles', 'missed-wins', 'game-blunders'] as const
/**
 * Where a mistakes set draws from: puzzles missed in Puzzles or Puzzle Storm, wins the
 * owner let slip in their games, and the blunders they made in them.
 */
export type MistakeCategory = (typeof MISTAKE_CATEGORIES)[number]

export interface MistakeSources {
  /** Misses from rated puzzles and Puzzle Storm (game puzzles are taken from `ownPuzzles`). */
  misses: readonly Pick<Miss, 'puzzleId' | 'source'>[]
  ownPuzzles: readonly Pick<OwnPuzzle, 'id' | 'kind'>[]
}

const categoryOf = (kind: OwnPuzzle['kind']): MistakeCategory =>
  kind === 'missed-win' ? 'missed-wins' : 'game-blunders'

/** Puzzle ids per category, each id once and in first-seen order. */
export function mistakeIdsByCategory({
  misses,
  ownPuzzles,
}: MistakeSources): Record<MistakeCategory, string[]> {
  const ids: Record<MistakeCategory, Set<string>> = {
    'missed-puzzles': new Set(),
    'missed-wins': new Set(),
    'game-blunders': new Set(),
  }
  for (const miss of misses) if (miss.source !== 'games') ids['missed-puzzles'].add(miss.puzzleId)
  for (const puzzle of ownPuzzles) ids[categoryOf(puzzle.kind)].add(puzzle.id)
  return {
    'missed-puzzles': [...ids['missed-puzzles']],
    'missed-wins': [...ids['missed-wins']],
    'game-blunders': [...ids['game-blunders']],
  }
}

/** The ids of the chosen categories, in category order, without repeats. */
export const selectMistakeIds = (
  byCategory: Record<MistakeCategory, readonly string[]>,
  categories: readonly MistakeCategory[],
): string[] => [
  ...new Set(MISTAKE_CATEGORIES.filter((c) => categories.includes(c)).flatMap((c) => byCategory[c])),
]

/**
 * The puzzles a "your mistakes" set draws from: every puzzle the owner has ever missed
 * (even ones since fixed, since repetition is the point) and every puzzle made from their
 * games, each once, limited to puzzles that can still be found.
 */
export function mistakePuzzleRefs(missedIds: Iterable<string>, lookup: PuzzleLookup): PoolPuzzleRef[] {
  const refs = new Map<string, PoolPuzzleRef>()
  for (const id of missedIds) {
    if (refs.has(id)) continue
    const puzzle = lookup.get(id)
    if (puzzle) refs.set(id, { id, rating: puzzle.rating, themes: puzzle.themes })
  }
  return [...refs.values()]
}

/** The rating span of a set of puzzles, for display; [0, 0] when empty. */
export function ratingSpan(refs: readonly PoolPuzzleRef[]): [number, number] {
  if (refs.length === 0) return [0, 0]
  const ratings = refs.map((ref) => ref.rating)
  return [Math.min(...ratings), Math.max(...ratings)]
}
