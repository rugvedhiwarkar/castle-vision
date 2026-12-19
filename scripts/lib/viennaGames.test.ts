import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import {
  followBook,
  E5_FILTER,
  isCandidate,
  isClean,
  meanLoss,
  OTHER_FILTER,
  positionKey,
  whiteLosses,
  type Book,
} from './viennaGames.ts'

const keyAfter = (...sans: string[]) => {
  const chess = new Chess()
  for (const san of sans) chess.move(san)
  return positionKey(chess.fen())
}

const BOOK: Book = new Map([
  [keyAfter(), { san: 'e4', chapterId: 'introduction' }],
  [keyAfter('e4', 'e5'), { san: 'Nc3', chapterId: 'introduction' }],
  [keyAfter('e4', 'e5', 'Nc3', 'Nf6'), { san: 'f4', chapterId: 'gambit-ng8' }],
])

describe('followBook', () => {
  it('counts the plies until the book runs out', () => {
    expect(followBook(['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'exf4', 'e5'], BOOK)).toEqual({
      plies: 6,
      chapterId: 'gambit-ng8',
      whiteLeft: false,
    })
  })

  it('stops where Black leaves the book', () => {
    expect(followBook(['e4', 'c5', 'Nc3'], BOOK)).toEqual({
      plies: 2,
      chapterId: 'introduction',
      whiteLeft: false,
    })
  })

  it('notices White leaving the book', () => {
    expect(followBook(['e4', 'e5', 'Nf3'], BOOK).whiteLeft).toBe(true)
  })
})

describe('isCandidate', () => {
  const headers = {
    Event: 'Rated Classical game',
    Result: '1-0',
    Termination: 'Normal',
    WhiteElo: '1700',
    BlackElo: '1650',
  }
  const follow = { plies: 12, chapterId: 'gambit-ng8', whiteLeft: false }

  it('takes a clean White win at the level', () => {
    expect(isCandidate(headers, 60, follow, OTHER_FILTER)).toBe(true)
  })

  it('lets shorter, lower-rated games in against 1...e5', () => {
    expect(isCandidate({ ...headers, WhiteElo: '1350' }, 30, { ...follow, plies: 8 }, E5_FILTER)).toBe(true)
    expect(isCandidate({ ...headers, WhiteElo: '1350' }, 30, { ...follow, plies: 8 }, OTHER_FILTER)).toBe(
      false,
    )
  })

  it('leaves out bullet, losses, time forfeits, short games and early deviations', () => {
    expect(isCandidate({ ...headers, Event: 'Rated Bullet game' }, 60, follow, OTHER_FILTER)).toBe(false)
    expect(isCandidate({ ...headers, Result: '0-1' }, 60, follow, OTHER_FILTER)).toBe(false)
    expect(isCandidate({ ...headers, Termination: 'Time forfeit' }, 60, follow, OTHER_FILTER)).toBe(false)
    expect(isCandidate(headers, 30, follow, OTHER_FILTER)).toBe(false)
    expect(isCandidate(headers, 60, { ...follow, plies: 6 }, OTHER_FILTER)).toBe(false)
    expect(isCandidate(headers, 60, { ...follow, whiteLeft: true }, OTHER_FILTER)).toBe(false)
  })
})

describe('whiteLosses', () => {
  it('reads each White move from the scores either side of it', () => {
    // Ply 10 (White): +30 before, and the position after is -20 for Black: no loss.
    // Ply 12 (White): +50 before, +250 for Black after: 300 lost.
    expect(whiteLosses([30, -20, 50, 250, -100], 10)).toEqual([10, 300])
  })

  it('forgives slow wins but not a thrown-away one', () => {
    expect(whiteLosses([900, -600], 20)).toEqual([0])
    expect(whiteLosses([900, 0], 20)).toEqual([900])
  })

  it('starts on a Black move when the book ended on one', () => {
    expect(whiteLosses([40, 30, -10], 11)).toEqual([20])
  })
})

describe('isClean and meanLoss', () => {
  it('judge the losses', () => {
    expect(isClean([0, 40, 120])).toBe(true)
    expect(isClean([0, 121])).toBe(false)
    expect(meanLoss([10, 30])).toBe(20)
    expect(meanLoss([])).toBe(0)
  })
})
