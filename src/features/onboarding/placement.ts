import { levelFromRating, type Level } from '@/features/profiles/level'
import type { Puzzle } from '@/features/tactics/puzzle'
import { pickPuzzle } from '@/features/tactics/trainer/selection'
import type { Rng } from '@/lib/random'

/**
 * "Find my level": six puzzles, each aimed at the current estimate, which moves up after a
 * solve and down after a miss by shrinking steps. Six answers are too few for the trainer's
 * Glicko to move far, so the steps are large enough to travel from the middle to either end
 * of the pool (about 400 or 2200); the puzzle rating then refines the rest as the player trains.
 */

export const PLACEMENT_PUZZLES = 6

/** How far the estimate moves after each answer, first to last. */
const STEPS = [400, 300, 200, 150, 100, 75] as const

/** Where the estimate may go: the bundled pool covers 400–2599. */
const RANGE = { min: 400, max: 2500 } as const

/** Where a player who chose no band starts: the middle of the improving players. */
export const PLACEMENT_START = 1050

/**
 * Short, clear puzzles: one or two moves to find, and not the kinds whose answer is a quiet or
 * waiting move, which a stranger to the trainer could find unfair.
 */
const UNSUITED_THEMES: ReadonlySet<string> = new Set(['zugzwang', 'defensiveMove', 'quietMove'])

export const isPlacementPuzzle = (puzzle: Puzzle): boolean =>
  puzzle.moves.length <= 4 && !puzzle.themes.some((theme) => UNSUITED_THEMES.has(theme))

export interface PlacementAnswer {
  puzzleId: string
  rating: number
  solved: boolean
}

export interface PlacementState {
  estimate: number
  answers: readonly PlacementAnswer[]
}

export const startPlacement = (start = PLACEMENT_START): PlacementState => ({
  estimate: Math.min(RANGE.max, Math.max(RANGE.min, start)),
  answers: [],
})

export const isPlacementDone = (state: PlacementState): boolean => state.answers.length >= PLACEMENT_PUZZLES

export function answerPlacement(state: PlacementState, puzzle: Puzzle, solved: boolean): PlacementState {
  if (isPlacementDone(state)) return state
  const step = STEPS[state.answers.length] ?? 0
  const moved = state.estimate + (solved ? step : -step)
  return {
    estimate: Math.min(RANGE.max, Math.max(RANGE.min, moved)),
    answers: [...state.answers, { puzzleId: puzzle.id, rating: puzzle.rating, solved }],
  }
}

/** The next puzzle, near the estimate and not one already shown; `null` once all six are done. */
export function nextPlacementPuzzle(
  candidates: readonly Puzzle[],
  state: PlacementState,
  rng: Rng,
): Puzzle | null {
  if (isPlacementDone(state)) return null
  return pickPuzzle(candidates, {
    themes: [],
    match: 'any',
    target: state.estimate,
    played: new Set(state.answers.map((answer) => answer.puzzleId)),
    rng,
  })
}

export const placementLevel = (state: PlacementState): Level => levelFromRating(state.estimate, 'puzzles')
