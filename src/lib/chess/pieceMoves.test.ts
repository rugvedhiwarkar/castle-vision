import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import {
  attackedSquares,
  boardDestinations,
  movePiece,
  parsePlacement,
  pieceDestinations,
  toPlacement,
} from './pieceMoves'
import type { Square } from './square'

/** Real positions with no check and no pins, where every legal move is just how the pieces move. */
const POSITIONS = [
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1',
  'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w - - 0 5',
  'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R b - - 0 5',
  '8/2k5/3p4/1p2p3/4P3/1P3N2/2P2KP1/3R4 w - - 0 30',
  '6k1/5ppp/8/3q4/8/2N5/5PPP/3R2K1 w - - 0 1',
  '4k3/8/8/3K4/8/8/8/8 w - - 0 1',
  '4k3/8/3r4/8/2K5/8/8/8 w - - 0 1',
]

const chessJsDestinations = (fen: string, from: Square): Square[] => [
  ...new Set(
    new Chess(fen)
      .moves({ square: from, verbose: true })
      .filter((move) => !move.isEnPassant() && !move.isKingsideCastle() && !move.isQueensideCastle())
      .map((move) => move.to as Square),
  ),
]

describe('pieceDestinations', () => {
  it('moves every piece as chess.js does, kings included', () => {
    for (const fen of POSITIONS) {
      const chess = new Chess(fen)
      const board = parsePlacement(fen)
      for (const piece of chess.board().flat()) {
        if (!piece || piece.color !== chess.turn()) continue
        const from = piece.square as Square
        expect(pieceDestinations(board, from).toSorted(), `${fen} ${from}`).toEqual(
          chessJsDestinations(fen, from).toSorted(),
        )
      }
    }
  })

  it('works on boards without kings', () => {
    const board = parsePlacement('8/8/8/8/3R4/8/8/8')
    expect(pieceDestinations(board, 'd4')).toHaveLength(14)
    const knight = parsePlacement('8/8/8/8/8/8/8/N7')
    expect(pieceDestinations(knight, 'a1').toSorted()).toEqual(['b3', 'c2'])
  })

  it('stops at its own pieces and captures the other side’s', () => {
    const board = parsePlacement('8/8/3p4/8/3R1P2/8/8/8')
    const dests = pieceDestinations(board, 'd4')
    expect(dests).toContain('d6')
    expect(dests).not.toContain('d7')
    expect(dests).toContain('e4')
    expect(dests).not.toContain('f4')
  })

  it('pushes a pawn one or two from home, and captures only diagonally', () => {
    const board = parsePlacement('8/8/8/8/8/3p1p2/4P3/8')
    expect(pieceDestinations(board, 'e2').toSorted()).toEqual(['d3', 'e3', 'e4', 'f3'])
    const blocked = parsePlacement('8/8/8/8/8/4p3/4P3/8')
    expect(pieceDestinations(blocked, 'e2')).toEqual([])
  })

  it('never walks a king into an attack', () => {
    const board = parsePlacement('8/8/8/8/3K4/8/8/4r3')
    expect(pieceDestinations(board, 'd4')).not.toContain('e4')
    expect(pieceDestinations(board, 'd4')).toContain('d5')
  })
})

describe('attackedSquares', () => {
  it('gives a pawn its two diagonals, whatever stands there', () => {
    expect(attackedSquares(parsePlacement('8/8/8/8/8/8/P7/8'), 'a2')).toEqual(['b3'])
  })
})

describe('boards', () => {
  it('reads and writes placements', () => {
    for (const fen of POSITIONS) expect(toPlacement(parsePlacement(fen))).toBe(fen.split(' ')[0])
    expect(() => parsePlacement('8/8/8')).toThrow(SyntaxError)
  })

  it('moves pieces, queening a pawn on the last rank', () => {
    const board = movePiece(parsePlacement('8/4P3/8/8/8/8/8/8'), 'e7', 'e8')
    expect(toPlacement(board)).toBe('4Q3/8/8/8/8/8/8/8')
  })

  it('lists every piece of a side that can move', () => {
    const dests = boardDestinations(parsePlacement('8/8/8/8/8/8/8/R6p'), 'white')
    expect(dests.get('a1')).toContain('a8')
    expect(dests.has('h1')).toBe(false)
  })
})
