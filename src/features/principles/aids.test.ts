import { describe, expect, it } from 'vitest'
import { applySan, INITIAL_FEN } from '@/lib/chess/position'
import { centreShading, dangerMarks } from './aids'

describe('lesson board drawings', () => {
  it('shade the centre while the coach talks about it', () => {
    expect(centreShading('A pawn in the centre takes space.')).toEqual(['d4', 'e4', 'd5', 'e5'])
    expect(centreShading('The sixteen squares of the wider centre.')).toHaveLength(16)
    expect(centreShading('Bring out a knight.')).toEqual([])
  })

  it('circle pieces that can be won while the coach talks about loose pieces', () => {
    let fen = INITIAL_FEN
    for (const san of ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6']) fen = applySan(fen, san)?.fen ?? fen
    // The queen on h5 is attacked by the knight; e5 is guarded by the knight on c6.
    expect(dangerMarks(fen, 'Is anything loose?')).toEqual([{ square: 'h5', attacker: 'f6' }])
    expect(dangerMarks(fen, 'Develop a knight.')).toEqual([])
  })
})
