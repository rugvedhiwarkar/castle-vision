import { describe, expect, it } from 'vitest'
import { chooseFlipped, judgeFlipped, type FlippedCandidate } from './middlegameExercises.ts'

const puzzle = (id: string, rating = 1000, danger = 'fork'): FlippedCandidate => ({
  danger,
  id,
  fen: id,
  moves: 'a2a3 b7b6',
  rating,
})

/** One safe move, a blunder and enough other poor moves. */
const SCORES = { e2e4: 20, a2a3: -400, h2h3: -100, g2g3: -90, f2f3: -120 }

describe('flipped puzzles', () => {
  it('accepts a real blunder when only some moves are safe', () => {
    expect(judgeFlipped(puzzle('x'), SCORES)).toMatchObject({ loss: 420, safe: 1 })
  })

  it('rejects a first move that does not really lose', () => {
    expect(judgeFlipped(puzzle('x'), { ...SCORES, a2a3: -50 })).toBeNull()
  })

  it('rejects positions already lost or already won', () => {
    expect(judgeFlipped(puzzle('x'), { e2e4: -300, a2a3: -900 })).toBeNull()
    expect(judgeFlipped(puzzle('x'), { e2e4: 900, a2a3: 100 })).toBeNull()
  })

  it('rejects positions where almost every move is safe', () => {
    expect(judgeFlipped(puzzle('x'), { e2e4: 20, h2h3: 10, g2g3: 0, a2a3: -400 })).toBeNull()
  })

  it('keeps a spread of each danger, easy to hard', () => {
    const candidates = [puzzle('c', 1300), puzzle('a', 800), puzzle('b', 1000), puzzle('m', 900, 'mate')]
    const chosen = chooseFlipped(candidates, () => SCORES, 2)
    expect(chosen.get('fork')?.map((choice) => choice.puzzle.id)).toEqual(['a', 'b'])
    expect(chosen.get('mate')).toHaveLength(1)
  })
})
