import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { Score } from '@/features/analysis/engine'
import type { MoveReview } from './review'
import { explainLine } from './reviewSteps'
import { slipFacts, slipMoves } from './slipFacts'

const cp = (value: number): Score => ({ kind: 'cp', value })

const after = (...sans: string[]) => {
  const chess = new Chess()
  for (const san of sans) chess.move(san)
  return chess.fen()
}

// 1. e4 e5 2. Nf3 Nc6 3. h3?!: a wasted tempo where Bc4 develops.
const before = after('e4', 'e5', 'Nf3', 'Nc6')
const fenAfter = after('e4', 'e5', 'Nf3', 'Nc6', 'h3')

const slip: MoveReview = {
  ply: 5,
  color: 'white',
  san: 'h3',
  uci: 'h2h3',
  fenBefore: before,
  before: cp(40),
  after: cp(-10),
  best: { uci: 'f1c4', san: 'Bc4', pv: ['f1c4', 'g8f6'] },
  line: ['f1c4', 'g8f6'],
  second: null,
  judgement: null,
  accuracy: 70,
  classification: 'inaccuracy',
}

const line = (fen: string, pv: string[]) =>
  explainLine(fen, pv, { limit: 6, score: cp(0), previousCapture: null })

const input = {
  moveNumber: '3.',
  move: slip,
  fenAfter,
  playedLine: line(fenAfter, ['g8f6']),
  bestLine: line(before, ['f1c4', 'g8f6']),
}

describe('slipFacts', () => {
  it('compares what the move played and Stockfish’s choice lead to', () => {
    const facts = slipFacts({ ...input, owner: 'white' })
    expect(facts).toMatchObject({
      move: '3. h3',
      playedBy: 'you',
      evaluation: { before: '+0.40', after: '−0.10' },
      played: { line: ['Nf6'] },
      better: { move: 'Bc4', line: ['Bc4', 'Nf6'] },
    })
    expect(facts?.differences).toContainEqual({
      fact: 'You: knights and bishops still at home',
      afterPlayed: 3,
      afterBetter: 2,
    })
    expect(facts?.differences.some((entry) => entry.fact.startsWith('material'))).toBe(false)
  })

  it('speaks of the opponent’s slip from the player’s side', () => {
    const facts = slipFacts({ ...input, owner: 'black' })
    expect(facts?.playedBy).toBe('your opponent')
    expect(facts?.evaluation).toEqual({ before: '−0.40', after: '+0.10' })
    expect(facts?.differences[0]?.fact).toMatch(/^Your opponent: /)
  })

  it('lists every move the explanation may name', () => {
    const facts = slipFacts({ ...input, owner: 'white' })
    expect(facts && slipMoves(facts)).toEqual(['h3', 'Bc4', 'Nf6', 'Bc4', 'Nf6'])
  })

  it('has nothing to compare without Stockfish’s choice', () => {
    expect(slipFacts({ ...input, owner: 'white', move: { ...slip, best: null } })).toBeNull()
  })
})
