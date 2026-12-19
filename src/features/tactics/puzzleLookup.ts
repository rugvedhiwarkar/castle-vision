import { useMemo } from 'react'
import { useOwnPuzzles } from '@/features/games/puzzles/store'
import type { Puzzle } from './puzzle'
import type { PuzzlePool } from './puzzlePool'

/** Finds a puzzle by id among the bundled Lichess puzzles and those made from the owner's games. */
export interface PuzzleLookup {
  get(id: string): Puzzle | undefined
  has(id: string): boolean
}

export function combineLookup(pool: PuzzlePool, own: readonly Puzzle[]): PuzzleLookup {
  const byId = new Map(own.map((puzzle) => [puzzle.id, puzzle]))
  return {
    get: (id) => pool.byId.get(id) ?? byId.get(id),
    has: (id) => pool.byId.has(id) || byId.has(id),
  }
}

/**
 * The combined lookup, or null while the owner's puzzles are still being read, so that
 * nothing mistakes a puzzle that is merely loading for one that is gone.
 */
export function usePuzzleLookup(pool: PuzzlePool): PuzzleLookup | null {
  const { status, records } = useOwnPuzzles()
  return useMemo(() => (status === 'loading' ? null : combineLookup(pool, records)), [pool, status, records])
}
