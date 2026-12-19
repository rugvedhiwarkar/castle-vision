import { describe, expect, it } from 'vitest'
import type { Score } from '@/features/analysis/engine'
import { applyMove, INITIAL_FEN } from '@/lib/chess/position'
import { parseUci } from '@/lib/chess/uci'
import { classifyMove, hangingPieces, isSacrifice, type ClassifyInput } from './classification'

const cp = (value: number): Score => ({ kind: 'cp', value })
const after = (fen: string, uci: string): string => {
  const applied = applyMove(fen, parseUci(uci))
  if (!applied) throw new Error(`illegal ${uci}`)
  return applied.fen
}

/** A quiet Greek-gift position: Bxh7+ gives the bishop for a pawn against the king. */
const GREEK = 'r1bq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 8'

const input = (overrides: Partial<ClassifyInput> = {}): ClassifyInput => ({
  color: 'white',
  uci: 'e2e4',
  san: 'e4',
  fenBefore: INITIAL_FEN,
  fenAfter: after(INITIAL_FEN, 'e2e4'),
  winBefore: 53,
  winAfter: 53,
  engine: { move: 'e2e4', score: cp(30), second: { move: 'd2d4', score: cp(25) } },
  judgement: null,
  inBook: false,
  previous: null,
  ...overrides,
})

describe('hangingPieces', () => {
  it('finds pieces attacked by something cheaper or attacked and undefended', () => {
    // The knight on c3 can be taken by the b4 pawn; the loose rook on h1 by the queen.
    const fen = '4k3/8/8/8/1p5q/2N5/8/4K2R w - - 0 1'
    expect([...hangingPieces(fen, 'white').keys()].toSorted()).toEqual(['c3', 'h1'])
  })

  it('ignores defended pieces attacked only by dearer ones, and lets the king take only loose pieces', () => {
    expect(hangingPieces('4k3/8/8/8/8/2B5/3K4/2r5 w - - 0 1', 'white').size).toBe(0)
    expect(hangingPieces('8/8/8/8/8/8/3k4/3BK3 w - - 0 1', 'white').size).toBe(0)
    expect([...hangingPieces('8/8/8/8/8/8/2k5/3B2K1 w - - 0 1', 'white').keys()]).toEqual(['d1'])
  })
})

describe('isSacrifice', () => {
  it('spots a piece given for less', () => {
    expect(isSacrifice(GREEK, after(GREEK, 'd3h7'), 'd3h7', 'white')).toBe(true)
  })

  it('does not count an even trade or a quiet move', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4'
    expect(isSacrifice(fen, after(fen, 'b5c6'), 'b5c6', 'white')).toBe(false)
    expect(isSacrifice(fen, after(fen, 'e1g1'), 'e1g1', 'white')).toBe(false)
  })
})

describe('classifyMove', () => {
  it('marks theory as book and a lone legal move as forced', () => {
    expect(classifyMove(input({ inBook: true, judgement: 'inaccuracy' }))).toBe('book')
    const fen = 'k7/8/8/8/8/8/1q6/K7 w - - 0 1'
    // With one legal move, the analysis has no second line.
    const engine = { move: 'a1b2', score: cp(-500), second: null }
    expect(classifyMove(input({ fenBefore: fen, fenAfter: after(fen, 'a1b2'), uci: 'a1b2', engine }))).toBe(
      'forced',
    )
  })

  it('keeps the judgement of a bad move', () => {
    expect(classifyMove(input({ judgement: 'inaccuracy', winAfter: 45 }))).toBe('inaccuracy')
    expect(classifyMove(input({ judgement: 'blunder', winAfter: 30 }))).toBe('blunder')
  })

  it('calls an error after the opponent’s error a miss when it only gives the gift back', () => {
    const previous = { uci: 'e7e5', san: 'e5', judgement: 'blunder' as const, moverWinBefore: 50 }
    expect(classifyMove(input({ previous, judgement: 'mistake', winBefore: 80, winAfter: 52 }))).toBe('miss')
    expect(classifyMove(input({ previous, judgement: 'blunder', winBefore: 80, winAfter: 30 }))).toBe(
      'blunder',
    )
    const slip = { ...previous, judgement: 'inaccuracy' as const }
    expect(classifyMove(input({ previous: slip, judgement: 'mistake', winAfter: 45 }))).toBe('mistake')
  })

  it('grades other moves by how close they came to Stockfish', () => {
    const other = { uci: 'd2d4', san: 'd4', fenAfter: after(INITIAL_FEN, 'd2d4') }
    expect(classifyMove(input({ ...other, winAfter: 53 }))).toBe('best')
    expect(classifyMove(input({ ...other, winAfter: 52 }))).toBe('excellent')
    expect(classifyMove(input({ ...other, winAfter: 49 }))).toBe('good')
  })

  it('calls the engine’s move great when the alternatives were clearly worse', () => {
    const lonely = { move: 'e2e4', score: cp(30), second: { move: 'd2d4', score: cp(-300) } }
    expect(classifyMove(input({ engine: lonely }))).toBe('great')
    expect(classifyMove(input())).toBe('best')
    expect(classifyMove(input({ engine: { ...lonely, second: undefined } }))).toBe('best')
    expect(classifyMove(input({ engine: lonely, winAfter: 10 }))).toBe('best')
  })

  it('does not praise an obvious recapture as great', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2B5/4p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 4'
    const lonely = { move: 'd7c6', score: cp(0), second: { move: 'g8f6', score: cp(-300) } }
    const recapture = input({
      color: 'black',
      uci: 'd7c6',
      san: 'dxc6',
      fenBefore: fen,
      fenAfter: after(fen, 'd7c6'),
      engine: lonely,
      previous: { uci: 'b5c6', san: 'Bxc6', judgement: null, moverWinBefore: 50 },
    })
    expect(classifyMove(recapture)).toBe('best')
  })

  it('calls a sound sacrifice brilliant, but not when it loses or the game was already won', () => {
    const greek = {
      uci: 'd3h7',
      san: 'Bxh7+',
      fenBefore: GREEK,
      fenAfter: after(GREEK, 'd3h7'),
      engine: { move: 'd3h7', score: cp(150), second: { move: 'c1d2', score: cp(40) } },
    }
    expect(classifyMove(input({ ...greek, winBefore: 64, winAfter: 64 }))).toBe('brilliant')
    expect(classifyMove(input({ ...greek, winBefore: 45, winAfter: 45 }))).not.toBe('brilliant')
    expect(classifyMove(input({ ...greek, winBefore: 99, winAfter: 99 }))).not.toBe('brilliant')
  })
})
