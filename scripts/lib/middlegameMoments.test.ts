import { describe, expect, it } from 'vitest'
import { isMoment, partsOf } from './middlegameMoments.ts'

describe('real-game moments', () => {
  it('needs one move that stands out and that the player missed', () => {
    expect(isMoment({ best: 250, second: 50, playedBest: false })).toBe(true)
    expect(isMoment({ best: 250, second: 50, playedBest: true })).toBe(false)
    expect(isMoment({ best: 250, second: 150, playedBest: false })).toBe(false)
  })

  it('leaves out positions already won or already lost', () => {
    expect(isMoment({ best: 900, second: 500, playedBest: false })).toBe(false)
    expect(isMoment({ best: -300, second: -600, playedBest: false })).toBe(false)
  })

  it('sorts a moment by what the best move does', () => {
    expect(partsOf(new Set(['check', 'fork']), { best: 400 })).toEqual(['think', 'tactics'])
    expect(partsOf(new Set(['open-file']), { best: 150 })).toEqual(['plans'])
    expect(partsOf(new Set(['check']), { best: 9_995 })).toEqual(['think', 'attack'])
    expect(partsOf(new Set(['removes-threat']), { best: 20 })).toEqual(['defence'])
    expect(partsOf(new Set(['removes-threat']), { best: 400 })).toEqual([])
  })
})
