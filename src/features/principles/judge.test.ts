import { describe, expect, it } from 'vitest'
import { INITIAL_FEN } from '@/lib/chess/position'
import { follows, principleById, PRINCIPLES, ruleNumber } from './catalogue'
import {
  exerciseHintSquares,
  exerciseOutcome,
  hasRightMove,
  hintSquares,
  judgeExercise,
  mateScore,
  MATE_SCORE,
  rightMoves,
  TOLERANCE_CP,
  type ScoredPosition,
} from './judge'

/** The start, about the centre pawn, with made-up scores that test each verdict. */
const START: ScoredPosition = {
  fen: INITIAL_FEN,
  principles: ['centre-pawn'],
  scores: { e2e4: 30, d2d4: 25, c2c4: 20, g1f3: 18, h2h3: -5, f2f3: -60, g2g4: -90 },
}

describe('judging an exercise', () => {
  it('right: the rule’s move within half a pawn of the best', () => {
    expect(judgeExercise(START, 'e2e4')).toEqual({ kind: 'right', principle: 'centre-pawn', loss: 0 })
    expect(judgeExercise(START, 'd2d4')).toEqual({ kind: 'right', principle: 'centre-pawn', loss: 5 })
  })

  it('playable: good enough, but not what the rule asks', () => {
    expect(judgeExercise(START, 'g1f3')).toEqual({ kind: 'playable', loss: 12 })
    expect(judgeExercise(START, 'h2h3')).toEqual({ kind: 'playable', loss: 35 })
  })

  it('a miss: loses more than the tolerance', () => {
    expect(judgeExercise(START, 'f2f3')).toEqual({ kind: 'miss', loss: 90, principle: null })
    expect(judgeExercise(START, 'a2a3')).toEqual({ kind: 'miss', loss: Infinity, principle: null })
  })

  it('a principled move that loses is still a miss, and says which rule failed', () => {
    const gambit = { ...START, scores: { ...START.scores, d2d4: 30 - TOLERANCE_CP - 1 } }
    expect(judgeExercise(gambit, 'd2d4')).toEqual({ kind: 'miss', loss: 51, principle: 'centre-pawn' })
  })

  it('any hint makes it a miss', () => {
    expect(exerciseOutcome(judgeExercise(START, 'e2e4'), true)).toBe('miss')
    expect(exerciseOutcome(judgeExercise(START, 'e2e4'), false)).toBe('right')
  })

  it('lists the right moves best first, and knows a fair exercise from an unfair one', () => {
    expect(rightMoves(START)).toEqual(['e2e4', 'd2d4'])
    expect(hasRightMove(START)).toBe(true)
    expect(hasRightMove({ ...START, scores: { e2e4: -100, g1f3: 20 } })).toBe(false)
  })

  it('scores mates beyond any material', () => {
    expect(mateScore(2)).toBe(MATE_SCORE - 2)
    expect(mateScore(-3)).toBe(-MATE_SCORE + 3)
    expect(mateScore(1)).toBeGreaterThan(mateScore(4))
  })
})

describe('the rules', () => {
  it('each has a short wording and a chapter', () => {
    for (const principle of PRINCIPLES) {
      expect(principle.rule.length).toBeLessThan(80)
      expect(principle.chapter).not.toBe('')
    }
  })

  it('a "don’t" rule is followed by a good opening move and broken by its fault', () => {
    const queen = principleById('queen-home')
    expect(follows(queen, new Set(['develops']))).toBe(true)
    expect(follows(queen, new Set(['develops', 'early-queen']))).toBe(false)
    expect(follows(queen, new Set(['edge-pawn']))).toBe(false)
  })
})

describe('hints', () => {
  it('light up what the rule is about, not the answer', () => {
    expect(hintSquares(INITIAL_FEN, principleById('centre-pawn')).toSorted()).toEqual(
      ['d2', 'd4', 'd5', 'e2', 'e4', 'e5'].toSorted(),
    )
    expect(hintSquares(INITIAL_FEN, principleById('develop')).toSorted()).toEqual(['b1', 'c1', 'f1', 'g1'])
    expect(hintSquares(INITIAL_FEN, principleById('castle')).toSorted()).toEqual(['a1', 'e1', 'h1'])
  })
})

describe('tolerance per course', () => {
  const ADVANCED: ScoredPosition = {
    fen: INITIAL_FEN,
    principles: ['read-pawns'],
    scores: { e2e4: 30, d2d4: 0, c2c4: -10 },
  }

  it('judges the Advanced course’s rules within a third of a pawn', () => {
    expect(principleById('read-pawns').course).toBe('advanced')
    expect(judgeExercise(ADVANCED, 'd2d4')).toEqual({ kind: 'right', principle: 'read-pawns', loss: 30 })
    expect(judgeExercise(ADVANCED, 'c2c4').kind).toBe('miss')
    expect(judgeExercise({ ...ADVANCED, principles: ['centre-pawn'] }, 'c2c4').kind).not.toBe('miss')
  })

  it('numbers the Advanced rules on from Foundation’s fourteen', () => {
    expect(ruleNumber('count-tempi')).toBe(15)
    expect(ruleNumber('understand-openings')).toBe(30)
    expect(PRINCIPLES.filter((principle) => principle.course === 'advanced')).toHaveLength(16)
  })

  it('hints at the piece to move for an Advanced rule', () => {
    expect(exerciseHintSquares(ADVANCED)).toEqual(['e2'])
  })
})
