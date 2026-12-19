import { describe, expect, it } from 'vitest'
import { applySan, INITIAL_FEN } from '@/lib/chess/position'
import { formatMoves, movesLabel, type NumberedMove } from './notation'

const line = (sans: string[]): NumberedMove[] => {
  let fen = INITIAL_FEN
  return sans.map((san) => {
    const move = { san, fenBefore: fen }
    fen = applySan(fen, san)?.fen ?? ''
    return move
  })
}

describe('formatMoves', () => {
  const moves = line(['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5'])

  it('numbers a line from the start', () => {
    expect(formatMoves(moves)).toBe('1.e4 e5 2.Nc3 Nf6 3.f4 d5')
  })

  it('numbers a line that starts with a Black move', () => {
    expect(formatMoves(moves.slice(3))).toBe('2...Nf6 3.f4 d5')
  })

  it('formats nothing as an empty string', () => {
    expect(formatMoves([])).toBe('')
  })
})

describe('movesLabel', () => {
  it('names the start when no move has been played', () => {
    expect(movesLabel([], INITIAL_FEN)).toBe('Starting position')
    expect(movesLabel([], '4k3/8/8/8/8/8/8/4K3 w - - 0 1')).toBe('The lesson’s position')
  })
})
