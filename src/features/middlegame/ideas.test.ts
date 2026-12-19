import { describe, expect, it } from 'vitest'
import { readPlacement } from '@/features/principles/board'
import { parseUci } from '@/lib/chess/uci'
import { fitsIdea, hasMateInOne, ideaFacts, isWeakPawn, moveFitsIdea } from './ideas'

const tags = (fen: string, uci: string) => [...(ideaFacts(fen, parseUci(uci))?.tags ?? [])]

describe('ideaFacts: tactics', () => {
  it('returns null for an illegal move', () => {
    expect(ideaFacts('4k3/8/8/8/8/8/8/4K2R w - - 0 1', parseUci('e1e3'))).toBeNull()
  })

  it('sees a knight fork of king and rook', () => {
    expect(tags('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7')).toEqual(
      expect.arrayContaining(['check', 'fork', 'threat']),
    )
  })

  it('tells a pin from a skewer', () => {
    const pin = tags('4k3/4n3/8/8/8/8/8/R5K1 w - - 0 1', 'a1e1')
    expect(pin).toContain('pin')
    expect(pin).not.toContain('skewer')
    const skewer = tags('4r3/8/8/4k3/8/8/8/R5K1 w - - 0 1', 'a1e1')
    expect(skewer).toContain('skewer')
    expect(skewer).not.toContain('pin')
  })

  it('sees a discovered attack', () => {
    expect(tags('6k1/4q3/8/8/4N3/8/8/4R1K1 w - - 0 1', 'e4c5')).toContain('discovered')
  })

  it('tells winning a piece from a plain capture', () => {
    expect(tags('6k1/8/8/3n4/8/8/8/3R2K1 w - - 0 1', 'd1d5')).toEqual(
      expect.arrayContaining(['capture', 'wins-material']),
    )
    expect(tags('6k1/8/4p3/3n4/8/8/8/3R2K1 w - - 0 1', 'd1d5')).not.toContain('wins-material')
  })

  it('sees a new threat on a loose piece, and a mate threat', () => {
    expect(tags('6k1/8/8/3n4/8/8/8/R5K1 w - - 0 1', 'a1d1')).toContain('threat')
    expect(tags('6k1/5ppp/8/8/8/8/8/1R4K1 w - - 0 1', 'b1b7')).toEqual(
      expect.arrayContaining(['mate-threat', 'threat', 'seventh-rank']),
    )
  })
})

describe('ideaFacts: defence', () => {
  it('sees a piece moving out of an attack', () => {
    expect(tags('3r2k1/8/8/8/3N4/8/8/6K1 w - - 0 1', 'd4f5')).toContain('removes-threat')
  })

  it('sees luft stopping a back-rank mate', () => {
    const found = tags('r5k1/8/8/8/8/8/5PPP/6K1 w - - 0 1', 'h2h3')
    expect(found).toEqual(expect.arrayContaining(['luft', 'removes-threat']))
  })

  it('does not call a move that leaves the mate on the board a defence', () => {
    expect(tags('r5k1/8/8/8/8/P7/5PPP/6K1 w - - 0 1', 'a3a4')).not.toContain('removes-threat')
  })

  it('sees the capture of a piece bearing on the king', () => {
    expect(tags('6k1/8/8/8/8/7b/8/6KR w - - 0 1', 'h1h3')).toContain('trades-attacker')
  })
})

describe('ideaFacts: plans', () => {
  it('sees a rook coming to an open file', () => {
    expect(moveFitsIdea('6k1/pp4pp/8/8/8/8/PP4PP/1R4K1 w - - 0 1', 'b1c1', 'open-file')).toBe(true)
    expect(moveFitsIdea('6k1/pp4pp/8/8/8/8/PPP3PP/1R4K1 w - - 0 1', 'b1c1', 'open-file')).toBe(false)
  })

  it('recognises isolated, doubled and backward pawns', () => {
    const isolated = readPlacement('4k3/p1p5/8/8/8/8/8/4K3 w - - 0 1')
    const a7 = isolated.at('a7')
    expect(a7 && isWeakPawn(isolated, a7)).toBe(true)
    const chain = readPlacement('4k3/8/8/2p5/3p4/8/8/4K3 w - - 0 1')
    const d4 = chain.at('d4')
    expect(d4 && isWeakPawn(chain, d4)).toBe(false)
  })

  it('sees a piece newly attacking a weak pawn', () => {
    expect(tags('4k3/p7/8/8/8/8/8/1R4K1 w - - 0 1', 'b1a1')).toContain('weak-pawn')
  })

  it('knows an outpost: guarded by a pawn, safe from enemy pawns', () => {
    expect(tags('6k1/pp3ppp/8/8/4P3/2N5/PP3PPP/6K1 w - - 0 1', 'c3d5')).toContain('outpost')
    expect(tags('6k1/ppp2ppp/8/8/4P3/2N5/PP3PPP/6K1 w - - 0 1', 'c3d5')).not.toContain('outpost')
  })

  it('sees the worst piece improving', () => {
    expect(tags('6k1/8/8/8/3Q4/8/8/N5K1 w - - 0 1', 'a1b3')).toContain('worst-piece')
    expect(tags('6k1/8/8/8/3Q4/8/8/N5K1 w - - 0 1', 'd4d5')).not.toContain('worst-piece')
  })
})

describe('ideas', () => {
  it('counts checks, captures and threats as forcing', () => {
    expect(fitsIdea('forcing', new Set(['check']))).toBe(true)
    expect(fitsIdea('forcing', new Set(['open-file']))).toBe(false)
  })

  it('accepts any move for the idea of a safe move', () => {
    expect(fitsIdea('safe', new Set())).toBe(true)
  })

  it('finds a mate in one', () => {
    expect(hasMateInOne('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')).toBe(true)
    expect(hasMateInOne('6k1/5pp1/7p/8/8/8/8/R5K1 w - - 0 1')).toBe(false)
  })
})
