import { describe, expect, it } from 'vitest'
import {
  applyMove,
  attackersOf,
  isCheckmate,
  piecesOf,
  applySan,
  INITIAL_FEN,
  isInCheck,
  isPromotion,
  legalDestinations,
  movesFor,
  positionKey,
  positionProblem,
  sideToMove,
} from './position'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const PROMOTION = '8/4P3/8/8/8/8/k7/6K1 w - - 0 1'

const play = (sans: string[]): string => sans.reduce((fen, san) => applySan(fen, san)?.fen ?? '', INITIAL_FEN)

describe('positionProblem', () => {
  it.each([
    ['the starting position', START],
    ['a side to move that is in check', '4k3/8/8/8/8/8/4R3/4K3 b - - 0 1'],
    ['a promoted second queen', '4k3/8/8/8/8/8/PPPPPPP1/RNBQKBQR w KQ - 0 1'],
  ])('accepts %s', (_, fen) => expect(positionProblem(fen)).toBeNull())

  it.each([
    ['text that is no FEN', 'hello', 'not a valid position'],
    ['a missing king', '8/8/8/8/8/8/4R3/4K3 w - - 0 1', 'not a valid position'],
    ['Black in check with White to move', '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1', 'Black is in check'],
    ['White in check with Black to move', '4k3/4r3/8/8/8/8/8/4K3 b - - 0 1', 'White is in check'],
    ['kings side by side', '8/8/8/3kK3/8/8/8/8 w - - 0 1', 'Black is in check'],
    ['nine pawns', '4k3/8/8/8/8/P7/PPPPPPPP/4K3 w - - 0 1', 'more than 8 pawns'],
    ['seventeen pieces', '4k3/8/8/8/8/N7/PPPPPPPP/RNBQKBNR w - - 0 1', 'more than 16 pieces'],
  ])('refuses %s', (_, fen, reason) => expect(positionProblem(fen)).toContain(reason))
})

describe('position', () => {
  it('reports the side to move', () => {
    expect(sideToMove(START)).toBe('white')
    expect(sideToMove(applyMove(START, { from: 'e2', to: 'e4' })?.fen ?? '')).toBe('black')
  })

  it('applies legal moves and rejects illegal ones', () => {
    expect(applyMove(START, { from: 'g1', to: 'f3' })).toMatchObject({ san: 'Nf3', isCheck: false })
    expect(applyMove(START, { from: 'e2', to: 'e5' })).toBeNull()
  })

  it('detects checkmate', () => {
    const foolsMate = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2'
    const result = applyMove(foolsMate, { from: 'd8', to: 'h4' })
    expect(result).toMatchObject({ san: 'Qh4#', isCheck: true, isCheckmate: true })
    expect(isInCheck(result?.fen ?? '')).toBe(true)
  })

  it('lists legal destinations per square', () => {
    const dests = legalDestinations(START)
    expect(dests.size).toBe(10)
    expect(dests.get('g1')?.toSorted()).toEqual(['f3', 'h3'])
    expect(dests.get('e2')?.toSorted()).toEqual(['e3', 'e4'])
  })

  it('collapses the four promotion choices into one destination', () => {
    expect(legalDestinations(PROMOTION).get('e7')).toEqual(['e8'])
  })

  it('identifies promotion moves', () => {
    expect(isPromotion(PROMOTION, 'e7', 'e8')).toBe(true)
    expect(isPromotion(START, 'e2', 'e4')).toBe(false)
  })

  it('plays moves written in SAN, reporting them in UCI', () => {
    expect(applySan(START, 'Nf3')).toMatchObject({ san: 'Nf3', uci: { from: 'g1', to: 'f3' } })
    expect(applySan(PROMOTION, 'e8=N')).toMatchObject({
      san: 'e8=N',
      uci: { from: 'e7', to: 'e8', promotion: 'n' },
    })
    expect(applySan(START, 'Nf6')).toBeNull()
    expect(applySan(START, 'nonsense')).toBeNull()
  })

  it('keys positions without move counters, so transpositions match', () => {
    const viaKnights = play(['Nf3', 'Nf6', 'Nc3', 'Nc6'])
    const otherOrder = play(['Nc3', 'Nc6', 'Nf3', 'Nf6'])
    expect(positionKey(viaKnights)).toBe(positionKey(otherOrder))
    expect(positionKey(INITIAL_FEN)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -')
    expect(START).toBe(INITIAL_FEN)
  })
})

describe('piecesOf and attackersOf', () => {
  // The white knight on e5 forks the black king (g6), queen (d7) and rook (c6).
  const FORK = '8/3q4/2r3k1/4N3/8/8/8/4K3 b - - 0 1'

  it('lists the pieces on the board', () => {
    expect(piecesOf(FORK)).toEqual(
      expect.arrayContaining([
        { square: 'e5', type: 'n', color: 'white' },
        { square: 'g6', type: 'k', color: 'black' },
      ]),
    )
    expect(piecesOf(FORK)).toHaveLength(5)
  })

  it('finds the pieces attacking a square', () => {
    expect(attackersOf(FORK, 'd7', 'white')).toEqual(['e5'])
    expect(attackersOf(FORK, 'c6', 'white')).toEqual(['e5'])
    expect(attackersOf(FORK, 'e5', 'black')).toEqual([])
    expect(attackersOf(FORK, 'e6', 'black').toSorted()).toEqual(['c6', 'd7'])
  })

  it('recognises checkmate', () => {
    expect(isCheckmate('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')).toBe(true)
    expect(isCheckmate(INITIAL_FEN)).toBe(false)
  })
})

describe('movesFor', () => {
  it('lists the side to move’s moves', () => {
    expect(movesFor(START, 'white')).toHaveLength(20)
    expect(movesFor(START, 'white')).toContainEqual({ from: 'g1', to: 'f3', piece: 'n' })
  })

  it('lists the other side’s moves as if it were their turn, without the en-passant square', () => {
    const fen = play(['e4', 'd5', 'e5', 'f5'])
    expect(fen.split(' ')[3]).toBe('f6')
    const black = movesFor(fen, 'black')
    expect(black).toContainEqual({ from: 'd8', to: 'd6', piece: 'q' })
    expect(black).toContainEqual({ from: 'e7', to: 'e6', piece: 'p' })
  })
})
