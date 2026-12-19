import { describe, expect, it } from 'vitest'
import { SQUARES, type Square } from '@/lib/chess/square'
import { seededRng } from '@/lib/random'
import {
  ATTEMPT_WINDOW,
  assessSquares,
  pickWeakSquare,
  recordAttempts,
  weakestSquares,
  type SquareAttempt,
  type SquareRecords,
} from './squareStats'

const right = (ms = 1000): SquareAttempt => ({ ms, correct: true })
const wrong = (ms = 1000): SquareAttempt => ({ ms, correct: false })

/** Ten squares answered at a steady pace, so speed can be judged. */
const steady: SquareRecords = Object.fromEntries(
  SQUARES.slice(0, 10).map((square) => [square, [right(), right()]]),
)

const assess = (records: SquareRecords, square: Square) => assessSquares(records).get(square)

describe('recordAttempts', () => {
  it('keeps only the most recent answers of a square', () => {
    const attempts = Array.from({ length: ATTEMPT_WINDOW + 2 }, (_, index) => ({
      square: 'e4' as const,
      ms: index,
      correct: true,
    }))
    const answers = recordAttempts({}, attempts).e4
    expect(answers).toHaveLength(ATTEMPT_WINDOW)
    expect(answers?.[0]?.ms).toBe(2)
  })

  it('leaves the original records alone', () => {
    const records: SquareRecords = { e4: [right()] }
    recordAttempts(records, [{ square: 'e4', ms: 5, correct: false }])
    expect(records.e4).toHaveLength(1)
  })
})

describe('assessSquares', () => {
  it('gives no verdict on a single answer', () => {
    expect(assess({ e4: [wrong()] }, 'e4')).toMatchObject({ level: 'unknown', weakness: null })
    expect(assess({}, 'e4')).toMatchObject({ level: 'unknown', attempts: 0 })
  })

  it('calls a square weak when it is often missed', () => {
    expect(assess({ e4: [right(), wrong()] }, 'e4')?.level).toBe('weak')
  })

  it('calls one miss in eight shaky', () => {
    const answers = [wrong(), ...Array.from({ length: 7 }, () => right())]
    expect(assess({ e4: answers }, 'e4')?.level).toBe('shaky')
  })

  it('calls a reliably answered square solid', () => {
    expect(assess({ e4: [right(), right()] }, 'e4')?.level).toBe('solid')
  })

  it('does not judge speed until the player has a pace', () => {
    expect(assess({ e4: [right(9000), right(9000)] }, 'e4')?.level).toBe('solid')
  })

  it('judges speed against the player own pace', () => {
    expect(assess({ ...steady, h8: [right(1700), right(1700)] }, 'h8')?.level).toBe('weak')
    expect(assess({ ...steady, h8: [right(1300), right(1300)] }, 'h8')?.level).toBe('solid')
    const slowPlayer = Object.fromEntries(
      SQUARES.slice(0, 10).map((square) => [square, [right(4000), right(4000)]]),
    )
    expect(assess({ ...slowPlayer, h8: [right(4100), right(4100)] }, 'h8')?.level).toBe('solid')
  })

  it('uses the median, so one long pause does not condemn a square', () => {
    expect(assess({ ...steady, h8: [right(), right(), right(60_000)] }, 'h8')?.typicalMs).toBe(1000)
  })
})

describe('weakestSquares', () => {
  it('lists problem squares, worst first', () => {
    const records: SquareRecords = {
      a1: [right(), right()],
      b2: [wrong(), wrong()],
      c3: [wrong(), ...Array.from({ length: 7 }, () => right())],
    }
    expect(weakestSquares(assessSquares(records), 5).map(({ square }) => square)).toEqual(['b2', 'c3'])
  })
})

const tally = (records: SquareRecords, runs = 6400) => {
  const rng = seededRng(7)
  const counts = new Map<Square, number>()
  for (let run = 0; run < runs; run += 1) {
    const square = pickWeakSquare(records, [], rng)
    counts.set(square, (counts.get(square) ?? 0) + 1)
  }
  return counts
}

describe('pickWeakSquare', () => {
  it('asks weak squares far more often than solid ones, without dropping the solid ones', () => {
    const records: SquareRecords = Object.fromEntries(SQUARES.map((square) => [square, [right(), right()]]))
    records.e4 = [wrong(), wrong()]
    const counts = tally(records)
    expect(counts.get('e4') ?? 0).toBeGreaterThan((counts.get('a1') ?? 0) * 4)
    expect(counts.get('a1') ?? 0).toBeGreaterThan(0)
  })

  it('never returns an excluded square', () => {
    const records: SquareRecords = { e4: [wrong(), wrong()] }
    const rng = seededRng(3)
    for (let run = 0; run < 200; run += 1) {
      expect(pickWeakSquare(records, ['e4', 'd4'], rng)).not.toMatch(/^(e4|d4)$/)
    }
  })
})
