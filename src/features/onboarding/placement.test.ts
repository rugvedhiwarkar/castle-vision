import { describe, expect, it } from 'vitest'
import type { Puzzle } from '@/features/tactics/puzzle'
import { seededRng } from '@/lib/random'
import {
  answerPlacement,
  isPlacementDone,
  isPlacementPuzzle,
  nextPlacementPuzzle,
  PLACEMENT_PUZZLES,
  placementLevel,
  startPlacement,
  type PlacementState,
} from './placement'

const puzzle = (id: string, rating: number, moves = 2, themes: readonly string[] = []): Puzzle => ({
  id,
  fen: '8/8/8/8/8/8/8/8 w - - 0 1',
  moves: Array.from({ length: moves }, () => 'e2e4'),
  rating,
  themes,
})

/** Answers six puzzles at the estimate: solved while the puzzle is below `strength`. */
function placeAt(strength: number, start?: number): PlacementState {
  let state = startPlacement(start)
  for (let i = 0; i < PLACEMENT_PUZZLES; i += 1) {
    state = answerPlacement(state, puzzle(`p${i}`, state.estimate), state.estimate < strength)
  }
  return state
}

describe('placement', () => {
  it('takes only short, clear puzzles', () => {
    expect(isPlacementPuzzle(puzzle('a', 1000, 4, ['fork']))).toBe(true)
    expect(isPlacementPuzzle(puzzle('b', 1000, 6))).toBe(false)
    expect(isPlacementPuzzle(puzzle('c', 1000, 2, ['quietMove']))).toBe(false)
  })

  it('ends after six answers', () => {
    const state = placeAt(1200)
    expect(state.answers).toHaveLength(PLACEMENT_PUZZLES)
    expect(isPlacementDone(state)).toBe(true)
    expect(answerPlacement(state, puzzle('more', 1000), true)).toBe(state)
  })

  it('lands near the player, wherever it starts', () => {
    for (const strength of [500, 900, 1300, 1700, 2100]) {
      expect(Math.abs(placeAt(strength).estimate - strength)).toBeLessThanOrEqual(150)
    }
    // From a chosen band, up to about a thousand points either way.
    for (const strength of [400, 900, 1300, 1700]) {
      expect(Math.abs(placeAt(strength, 600).estimate - strength)).toBeLessThanOrEqual(150)
    }
  })

  it('reaches either end of the pool', () => {
    expect(placeAt(3000).estimate).toBeGreaterThanOrEqual(2200)
    expect(placeAt(0).estimate).toBe(400)
    expect(placementLevel(placeAt(0))).toEqual({ band: 'beginner', rating: 400, source: 'puzzles' })
  })

  it('aims each puzzle at the estimate and never repeats one', () => {
    const pool = [puzzle('low', 600), puzzle('mid', 1050), puzzle('high', 1500), puzzle('top', 2000)]
    const rng = seededRng(1)
    let state = startPlacement()
    const shown: string[] = []
    for (let i = 0; i < 4; i += 1) {
      const next = nextPlacementPuzzle(pool, state, rng)
      if (!next) throw new Error('No puzzle')
      shown.push(next.id)
      state = answerPlacement(state, next, true)
    }
    expect(new Set(shown).size).toBe(4)
    expect(nextPlacementPuzzle(pool, placeAt(1200), rng)).toBeNull()
  })
})
