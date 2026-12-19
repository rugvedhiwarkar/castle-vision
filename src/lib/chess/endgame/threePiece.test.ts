import { describe, expect, it } from 'vitest'
import fixtures from '../syzygy/fixtures/lichess.json'
import { threePieceMateDistance } from './threePiece'

interface LichessAnswer {
  category: string
  dtm: number | null
}

const pieceCount = (fen: string) => (fen.split(' ')[0] ?? '').replace(/[^a-zA-Z]/g, '').length
const threePiece = (fixtures as { fen: string; answer: LichessAnswer }[]).filter(
  ({ fen }) => pieceCount(fen) === 3,
)

describe('threePieceMateDistance', () => {
  it('agrees with the Lichess tablebase on every sampled position', () => {
    expect(threePiece.length).toBeGreaterThanOrEqual(100)
    for (const { fen, answer } of threePiece) {
      const expected =
        answer.category === 'win'
          ? { result: 'win', plies: answer.dtm }
          : answer.category === 'loss'
            ? { result: 'loss', plies: -(answer.dtm ?? 0) }
            : { result: 'draw' }
      expect({ fen, distance: threePieceMateDistance(fen) }).toEqual({ fen, distance: expected })
    }
  })

  it('tells stalemate and a hanging queen from a win', () => {
    expect(threePieceMateDistance('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toEqual({ result: 'draw' })
    expect(threePieceMateDistance('7k/6Q1/7K/8/8/8/8/8 b - - 0 1')).toEqual({ result: 'loss', plies: 0 })
    expect(threePieceMateDistance('6Qk/8/6K1/8/8/8/8/8 b - - 0 1')).toEqual({ result: 'draw' })
    expect(threePieceMateDistance('7k/8/6K1/8/8/8/8/1Q6 w - - 0 1')).toEqual({ result: 'win', plies: 1 })
  })

  it('reads endings with the piece on either side', () => {
    expect(threePieceMateDistance('8/8/8/8/8/5kq1/8/7K b - - 0 1')).toEqual({ result: 'win', plies: 1 })
  })

  it('refuses other material and illegal positions', () => {
    expect(threePieceMateDistance('8/8/8/8/8/8/8/KN5k w - - 0 1')).toBeNull()
    expect(threePieceMateDistance('8/8/8/8/8/8/8/KQ5k w - - 0 1')).toBeNull()
    expect(threePieceMateDistance('8/8/8/8/8/8/8/KQRk4 w - - 0 1')).toBeNull()
  })
})
