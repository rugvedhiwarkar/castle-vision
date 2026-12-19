import { describe, expect, it } from 'vitest'
import { applySan, INITIAL_FEN } from '@/lib/chess/position'
import { seededRng } from '@/lib/random'
import { BLUNDER_CP } from './playout'
import {
  boutGrade,
  breakCandidates,
  breaksARule,
  chooseRuleBreak,
  faultsOf,
  judgeBoutMove,
  MAX_RULE_BREAKS,
  PUNISH_GAIN_CP,
  wantsRuleBreak,
  type MoveContext,
} from './playout'
import { classifyMove, type MoveFacts } from './rules'

function factsOf(moves: readonly string[], san: string): MoveFacts {
  let fen = INITIAL_FEN
  for (const move of moves) fen = applySan(fen, move)?.fen ?? fen
  const played = applySan(fen, san)
  const facts = played && classifyMove(fen, played.uci)
  if (!facts) throw new Error(`Illegal ${san}`)
  return facts
}

const context = (facts: MoveFacts, extra: Partial<MoveContext> = {}): MoveContext => ({
  facts,
  moveNumber: 1,
  wasInCheck: false,
  centrePawnAfter: false,
  ...extra,
})

describe('faults in a play-out', () => {
  it('a nothing move with the centre empty breaks the centre rule early on', () => {
    expect(faultsOf(['centre-pawn'], context(factsOf([], 'a3')))).toEqual(['centre-pawn'])
    expect(faultsOf(['centre-pawn'], context(factsOf([], 'Nf3')))).toEqual([])
    expect(faultsOf(['centre-pawn'], context(factsOf([], 'a3'), { centrePawnAfter: true }))).toEqual([])
    expect(faultsOf(['centre-pawn'], context(factsOf([], 'a3'), { moveNumber: 9 }))).toEqual([])
  })

  it('a knight to the rim breaks the rule about aiming at the centre', () => {
    expect(faultsOf(['aim-centre'], context(factsOf(['e4', 'e5'], 'Na3')))).toEqual(['aim-centre'])
    expect(faultsOf(['aim-centre'], context(factsOf(['e4', 'e5'], 'Nf3')))).toEqual([])
  })

  it('an early queen breaks the queen rule, but not when it escapes check', () => {
    const queen = factsOf(['e4', 'e5'], 'Qh5')
    expect(faultsOf(['centre-pawn', 'queen-home'], context(queen, { centrePawnAfter: true }))).toEqual([
      'queen-home',
    ])
    expect(faultsOf(['queen-home'], context(queen, { wasInCheck: true }))).toEqual([])
  })
})

describe('judging a play-out move', () => {
  it('stops a rule break that costs something, notes one that does not', () => {
    expect(judgeBoutMove(['queen-home'], 80)).toEqual({
      kind: 'stop-rule',
      principle: 'queen-home',
      loss: 80,
    })
    expect(judgeBoutMove(['queen-home'], 20)).toEqual({ kind: 'note', principle: 'queen-home' })
  })

  it('stops a blunder whatever the rules say', () => {
    expect(judgeBoutMove([], BLUNDER_CP + 1)).toEqual({ kind: 'stop-blunder', loss: BLUNDER_CP + 1 })
    expect(judgeBoutMove([], 100)).toEqual({ kind: 'fine' })
  })

  it('grades: clean without a stop, solved after retries, missed when given up', () => {
    expect(boutGrade(0, false)).toBe('clean')
    expect(boutGrade(2, false)).toBe('solved')
    expect(boutGrade(0, true)).toBe('missed')
  })
})

describe('rule-breaker mode', () => {
  it('knows a rule break: early queen, edge pawn, pawn grab', () => {
    expect(breaksARule(factsOf(['e4', 'e5'], 'Qh5'))).toBe(true)
    expect(breaksARule(factsOf(['e4'], 'h6'))).toBe(true)
    expect(breaksARule(factsOf(['e4', 'd5'], 'exd5'))).toBe(true)
    expect(breaksARule(factsOf(['e4'], 'Nf6'))).toBe(false)
  })

  it('checks only human-looking breaks, likeliest first', () => {
    const queen = factsOf(['e4', 'e5'], 'Qh5')
    const knight = factsOf(['e4', 'e5'], 'Nf3')
    const pawn = factsOf(['e4', 'e5'], 'h3')
    expect(
      breakCandidates([
        { uci: 'g1f3', probability: 0.6, facts: knight },
        { uci: 'h2h3', probability: 0.01, facts: pawn },
        { uci: 'd1h5', probability: 0.05, facts: queen },
      ]).map((move) => move.uci),
    ).toEqual(['d1h5'])
  })

  it('plays a break only when it can be punished, and only a few times', () => {
    const rng = seededRng(1)
    expect(chooseRuleBreak([{ uci: 'd1h5', gain: PUNISH_GAIN_CP - 1 }], rng)).toBeNull()
    expect(chooseRuleBreak([{ uci: 'd1h5', gain: PUNISH_GAIN_CP }], rng)).toBe('d1h5')
    expect(wantsRuleBreak(MAX_RULE_BREAKS, () => 0)).toBe(false)
    expect(wantsRuleBreak(0, () => 0)).toBe(true)
  })
})
