import type { Rng } from '@/lib/random'
import { puzzlePlayer, type Puzzle } from '../puzzle'
import { matchesThemes, type ThemeMatch } from '../themeFilter'

/** Lichess's difficulty choices: puzzles this far from your rating. */
export const DIFFICULTIES = [
  { id: 'easiest', label: 'Easiest', offset: -600 },
  { id: 'easier', label: 'Easier', offset: -300 },
  { id: 'normal', label: 'Normal', offset: 0 },
  { id: 'harder', label: 'Harder', offset: 300 },
  { id: 'hardest', label: 'Hardest', offset: 600 },
] as const

export type Difficulty = (typeof DIFFICULTIES)[number]['id']

export const difficultyOffset = (difficulty: Difficulty): number =>
  DIFFICULTIES.find((option) => option.id === difficulty)?.offset ?? 0

/** Which side the player solves for; `random` takes puzzles for either. */
export const PLAY_AS = ['random', 'white', 'black'] as const
export type PlayAs = (typeof PLAY_AS)[number]

/** Rating windows tried in turn, so rare themes still find something nearby. */
const WINDOWS = [75, 150, 300, 600, 1200, Number.POSITIVE_INFINITY]
/** A window is accepted once it offers at least this many puzzles to choose from. */
const MIN_CHOICES = 8

/** What a stream of puzzles is drawn from. */
export interface PuzzleFilter {
  themes: readonly string[]
  match: ThemeMatch
  playAs?: PlayAs
}

export interface PickOptions extends PuzzleFilter {
  /** Ideal puzzle rating. */
  target: number
  /** Puzzles already played; avoided while unplayed ones match. */
  played: ReadonlySet<string>
  rng: Rng
}

/** All puzzles matching a theme selection and, optionally, a side to play. */
export const matchingPuzzles = (
  pool: readonly Puzzle[],
  { themes, match, playAs = 'random' }: PuzzleFilter,
): Puzzle[] =>
  pool.filter(
    (puzzle) =>
      matchesThemes(puzzle.themes, themes, match) && (playAs === 'random' || puzzlePlayer(puzzle) === playAs),
  )

/**
 * Picks the next puzzle: unplayed puzzles matching the filter, as close to the target
 * rating as the pool allows, chosen at random within that window. Falls back to
 * replaying when every matching puzzle has been played. `null` if nothing matches.
 */
export function pickPuzzle(pool: readonly Puzzle[], options: PickOptions): Puzzle | null {
  const { target, played, rng } = options
  const matching = matchingPuzzles(pool, options)
  const fresh = matching.filter((puzzle) => !played.has(puzzle.id))
  const candidates = fresh.length > 0 ? fresh : matching
  if (candidates.length === 0) return null

  for (const window of WINDOWS) {
    const near = candidates.filter((puzzle) => Math.abs(puzzle.rating - target) <= window)
    if (near.length >= MIN_CHOICES || (window === Number.POSITIVE_INFINITY && near.length > 0)) {
      return near[Math.floor(rng() * near.length)] ?? null
    }
  }
  return null
}
