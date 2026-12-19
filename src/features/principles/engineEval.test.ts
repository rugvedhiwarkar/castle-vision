import { describe, expect, it } from 'vitest'
import { scoreFor } from './engineEval'
import { MATE_SCORE } from './judge'

describe('engine scores for the side to move', () => {
  it('turns White’s centipawns round for Black', () => {
    expect(scoreFor({ kind: 'cp', value: 40 }, 'white')).toBe(40)
    expect(scoreFor({ kind: 'cp', value: 40 }, 'black')).toBe(-40)
  })

  it('scores mates beyond material, nearer mates higher', () => {
    expect(scoreFor({ kind: 'mate', moves: 2, winner: 'white' }, 'white')).toBe(MATE_SCORE - 2)
    expect(scoreFor({ kind: 'mate', moves: 2, winner: 'white' }, 'black')).toBe(-MATE_SCORE + 2)
    expect(scoreFor({ kind: 'mate', moves: 0, winner: 'black' }, 'white')).toBe(-MATE_SCORE)
  })
})
