import { describe, expect, it } from 'vitest'
import { applySan, sideToMove } from '@/lib/chess/position'
import { COLORS, SQUARES } from '@/lib/chess/square'
import { seededRng } from '@/lib/random'
import { createDrillMove, realPositions } from './moveDrill'

const puzzle = (fen: string) => ({ id: fen, fen, moves: [], rating: 1000, themes: [] })

describe('createDrillMove', () => {
  it('builds a legal position with the named move, for every square and side', () => {
    const rng = seededRng(11)
    for (const color of COLORS) {
      for (const target of SQUARES) {
        const move = createDrillMove(target, color, rng)
        expect(move.to).toBe(target)
        expect(sideToMove(move.fen)).toBe(color)
        expect(move.dests.get(move.from)).toContain(target)
        expect(applySan(move.fen, move.san)?.uci).toMatchObject({ from: move.from, to: target })
      }
    }
  })

  it('mixes quiet moves, captures and different pieces', () => {
    const rng = seededRng(12)
    const names = Array.from({ length: 200 }, () => createDrillMove('e5', 'white', rng).san)
    expect(names.some((san) => san.includes('x'))).toBe(true)
    expect(names.some((san) => !san.includes('x'))).toBe(true)
    for (const piece of ['N', 'B', 'R', 'Q', 'K']) {
      expect(names.some((san) => san.startsWith(piece))).toBe(true)
    }
    expect(names.some((san) => /^[a-h]/.test(san))).toBe(true)
  })

  it('never asks for a promotion', () => {
    const rng = seededRng(13)
    for (let run = 0; run < 100; run += 1) {
      expect(createDrillMove('e8', 'white', rng).san).not.toContain('=')
    }
  })

  it('uses a real position when one has a move to the square', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
    const move = createDrillMove('b5', 'white', seededRng(2), { white: [fen], black: [] })
    expect(move).toMatchObject({ fen, from: 'f1', san: 'Bb5' })
  })

  it('builds a position when no real one fits', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
    const move = createDrillMove('h7', 'white', seededRng(3), { white: [fen], black: [] })
    expect(move.fen).not.toBe(fen)
    expect(move.to).toBe('h7')
  })

  it('sorts real positions by the side to move', () => {
    const positions = realPositions({
      puzzles: [puzzle('8/8/8/8/8/8/8/K1k5 w - - 0 1'), puzzle('8/8/8/8/8/8/8/K1k5 b - - 0 1')],
    })
    expect(positions.white).toHaveLength(1)
    expect(positions.black).toHaveLength(1)
  })

  it('repeats exactly with the same seed', () => {
    expect(createDrillMove('c6', 'black', seededRng(4))).toEqual(createDrillMove('c6', 'black', seededRng(4)))
  })
})
