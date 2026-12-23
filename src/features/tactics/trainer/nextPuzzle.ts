import { defaultRng, type Rng } from '@/lib/random'
import type { Puzzle } from '../puzzle'
import type { PuzzlePool } from '../puzzlePool'
import type { ThemeQuery } from '../themeQuery'
import { trainerProgressStore, trainerSettingsStore } from './persistence'
import { difficultyOffset, pickPuzzle } from './selection'

let upNext: { key: string; puzzle: Puzzle | null } | null = null

/**
 * The puzzle the trainer shows next, from the stored settings and progress (read fresh, not from
 * render). It stays the same until one of them changes, so the training plan can show it on its
 * board before the player starts.
 */
export function nextPuzzle(
  pool: PuzzlePool,
  { themes, match }: ThemeQuery,
  rng: Rng = defaultRng,
): Puzzle | null {
  const { difficulty, playAs } = trainerSettingsStore.get()
  const { glicko, history } = trainerProgressStore.get()
  const last = history[0]
  const key = JSON.stringify([themes, match, difficulty, playAs, glicko.rating, last?.puzzleId, last?.at])
  if (upNext?.key !== key) {
    const puzzle = pickPuzzle(pool.puzzles, {
      themes,
      match,
      playAs,
      target: Math.round(glicko.rating + difficultyOffset(difficulty)),
      played: new Set(history.map((round) => round.puzzleId)),
      rng,
    })
    upNext = { key, puzzle }
  }
  return upNext.puzzle
}
