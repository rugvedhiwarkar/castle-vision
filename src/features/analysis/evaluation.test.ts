import { describe, expect, it } from 'vitest'
import { INITIAL_FEN } from '@/lib/chess/position'
import { formatLine, formatScore, whiteBarPercent, winningChances } from './evaluation'

describe('winningChances', () => {
  it('is even at 0 and symmetric', () => {
    expect(winningChances({ kind: 'cp', value: 0 })).toBe(0)
    expect(winningChances({ kind: 'cp', value: 300 })).toBeCloseTo(
      -winningChances({ kind: 'cp', value: -300 }),
    )
  })

  it('follows the Lichess curve', () => {
    // A pawn up is roughly a 59% share of the bar.
    expect(whiteBarPercent({ kind: 'cp', value: 100 })).toBeCloseTo(59.1, 1)
    expect(whiteBarPercent({ kind: 'cp', value: 1000 })).toBeGreaterThan(97)
  })

  it('fills the bar for a forced mate', () => {
    expect(whiteBarPercent({ kind: 'mate', moves: 5, winner: 'white' })).toBe(100)
    expect(whiteBarPercent({ kind: 'mate', moves: 0, winner: 'black' })).toBe(0)
  })
})

describe('formatScore', () => {
  it('shows pawns with a sign', () => {
    expect(formatScore({ kind: 'cp', value: 34 })).toBe('+0.34')
    expect(formatScore({ kind: 'cp', value: -120 })).toBe('−1.20')
    expect(formatScore({ kind: 'cp', value: 0 })).toBe('0.00')
  })

  it('shows mates', () => {
    expect(formatScore({ kind: 'mate', moves: 3, winner: 'white' })).toBe('#3')
    expect(formatScore({ kind: 'mate', moves: 2, winner: 'black' })).toBe('#−2')
  })
})

describe('formatLine', () => {
  it('numbers a line that starts with White', () => {
    expect(formatLine(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3'])).toBe('1. e4 e5 2. Nf3')
  })

  it('numbers a line that starts with Black', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    expect(formatLine(fen, ['c7c5', 'g1f3', 'd7d6'])).toBe('1… c5 2. Nf3 d6')
  })

  it('cuts the line and stops at an illegal move', () => {
    expect(formatLine(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3'], 2)).toBe('1. e4 e5')
    expect(formatLine(INITIAL_FEN, ['e2e4', 'e2e4'])).toBe('1. e4')
  })
})
