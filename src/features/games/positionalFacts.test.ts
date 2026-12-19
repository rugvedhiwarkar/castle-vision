import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { INITIAL_FEN } from '@/lib/chess/position'
import { positionFacts } from './positionalFacts'

const after = (...sans: string[]) => {
  const chess = new Chess()
  for (const san of sans) chess.move(san)
  return chess.fen()
}

describe('positionFacts', () => {
  it('describes the starting position', () => {
    const facts = positionFacts(INITIAL_FEN)
    expect(facts.material).toBe(0)
    expect(facts.white).toEqual({
      mobility: 20,
      undevelopedPieces: 4,
      king: 'not castled, can still castle',
      pawnsShieldingKing: 3,
      centreControl: 0,
      rooksOnOpenFiles: 0,
      rooksOnHalfOpenFiles: 0,
      doubledPawnFiles: [],
      isolatedPawnFiles: [],
    })
  })

  it('counts development, castling, the centre and rooks on open files', () => {
    // An Italian game: both sides have castled, and White has opened the centre.
    const fen = after(
      'e4',
      'e5',
      'Nf3',
      'Nc6',
      'Bc4',
      'Bc5',
      'O-O',
      'Nf6',
      'd4',
      'exd4',
      'Re1',
      'O-O',
      'e5',
      'd5',
    )
    const { white, black } = positionFacts(fen)
    expect(white.king).toBe('castled')
    expect(white.undevelopedPieces).toBe(2)
    expect(white.pawnsShieldingKing).toBe(3)
    expect(white.rooksOnHalfOpenFiles).toBe(0)
    expect(black.king).toBe('castled')
    expect(white.centreControl).toBeGreaterThan(0)
    expect(white.mobility).toBeGreaterThan(20)
  })

  it('counts rooks on open and half-open files', () => {
    const facts = positionFacts('4k3/4p3/8/8/8/8/PPP2PPP/3RRK2 w - - 0 1')
    expect(facts.white.rooksOnOpenFiles).toBe(1)
    expect(facts.white.rooksOnHalfOpenFiles).toBe(1)
  })

  it('notices a king that moved without castling', () => {
    expect(positionFacts(after('e4', 'e5', 'Ke2')).white.king).toBe('moved without castling')
  })
})
