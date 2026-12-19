import { describe, expect, it } from 'vitest'
import type { Score } from '@/features/analysis/engine'
import { INITIAL_FEN } from '@/lib/chess/position'
import { judgeLiveMove, mentionableMoves, type LiveMoveFact } from './liveFacts'
import { endingRemark, isKeyMoment, liveRemark } from './liveRemarks'

const cp = (value: number): Score => ({ kind: 'cp', value })

/** 1.e4 e5 2.Nf3 Nc6 3.Bc4, Black to move. */
const ITALIAN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3'

describe('judgeLiveMove', () => {
  it('marks the player’s best move and quotes no better one', () => {
    const judged = judgeLiveMove({
      ply: 1,
      uci: 'e2e4',
      fenBefore: INITIAL_FEN,
      before: { score: cp(30), pv: ['e2e4', 'e7e5'], depth: 12, second: { move: 'd2d4', score: cp(28) } },
      after: cp(32),
      playerColor: 'white',
      previous: null,
    })
    expect(judged?.fact).toMatchObject({
      side: 'you',
      played: 'e4',
      mark: 'best',
      better: null,
      moveNumber: '1.',
    })
    expect(judged?.previous).toMatchObject({ uci: 'e2e4', judgement: null })
  })

  it('names the better move and the swing from the player’s side after a blunder', () => {
    const judged = judgeLiveMove({
      ply: 6,
      uci: 'g8h6',
      fenBefore: ITALIAN,
      before: { score: cp(-20), pv: ['g8f6', 'd2d3'], depth: 12, second: null },
      after: cp(450),
      playerColor: 'black',
      previous: null,
    })
    expect(judged?.fact).toMatchObject({
      side: 'you',
      moveNumber: '3...',
      played: 'Nh6',
      mark: 'blunder',
      better: 'Nf6',
      line: ['Nf6', 'd3'],
      swing: '+0.20 → −4.50',
    })
  })

  it('speaks of the coach’s own moves as his', () => {
    const judged = judgeLiveMove({
      ply: 6,
      uci: 'g8f6',
      fenBefore: ITALIAN,
      before: { score: cp(-20), pv: ['g8f6'], depth: 12, second: null },
      after: cp(-20),
      playerColor: 'white',
      previous: null,
    })
    expect(judged?.fact.side).toBe('coach')
  })

  it('rejects an illegal move', () => {
    const before = { score: cp(0), pv: [], depth: 1, second: null }
    expect(
      judgeLiveMove({
        ply: 1,
        uci: 'e2e5',
        fenBefore: INITIAL_FEN,
        before,
        after: cp(0),
        playerColor: 'white',
        previous: null,
      }),
    ).toBeNull()
  })
})

const fact = (overrides: Partial<LiveMoveFact>): LiveMoveFact => ({
  ply: 9,
  moveNumber: '5.',
  side: 'you',
  played: 'Nxe5',
  mark: 'best',
  swing: '+0.40 → +0.40',
  better: null,
  line: ['Nxe5', 'Nxe5'],
  phase: 'opening',
  ...overrides,
})

describe('liveRemark', () => {
  it('names the better move after the player’s mistake', () => {
    const text = liveRemark(fact({ mark: 'mistake', played: 'Qh5', better: 'Nxe5', swing: '+0.40 → −1.20' }))
    expect(text).toContain('5. Qh5?')
    expect(text).toContain('Nxe5 was the move (Nxe5 Nxe5)')
  })

  it('never names the punishment for the coach’s own slip', () => {
    const text = liveRemark(fact({ side: 'coach', mark: 'blunder', better: 'Nf6', line: ['Nf6', 'd3'] }))
    expect(text).toContain('slip of mine')
    expect(text).not.toContain('Nf6')
  })

  it('stays quiet on routine moves most of the time', () => {
    const remarks = [1, 3, 5, 7, 9, 11].map((ply) => liveRemark(fact({ ply })))
    expect(remarks.filter(Boolean).length).toBeGreaterThan(0)
    expect(remarks.filter(Boolean).length).toBeLessThan(remarks.length)
    expect(liveRemark(fact({ side: 'coach', mark: 'best' }))).toBeNull()
  })

  it('lets remarks mention the line on the player’s moves, only the move itself on the coach’s', () => {
    expect(mentionableMoves(fact({ mark: 'mistake', played: 'Qh5', better: 'Nxe5' }))).toEqual([
      'Qh5',
      'Nxe5',
      'Nxe5',
      'Nxe5',
    ])
    expect(mentionableMoves(fact({ side: 'coach', mark: 'blunder', played: 'Nh6', better: 'Nf6' }))).toEqual([
      'Nh6',
    ])
  })
})

describe('isKeyMoment', () => {
  it('picks the remarks worth rewording', () => {
    expect(isKeyMoment(fact({ mark: 'blunder' }))).toBe(true)
    expect(isKeyMoment(fact({ mark: 'great' }))).toBe(true)
    expect(isKeyMoment(fact({ mark: 'inaccuracy' }))).toBe(false)
    expect(isKeyMoment(fact({ side: 'coach', mark: 'great' }))).toBe(false)
    expect(isKeyMoment(fact({ side: 'coach', mark: 'mistake' }))).toBe(true)
  })
})

describe('endingRemark', () => {
  it('congratulates a win and consoles a loss', () => {
    expect(endingRemark({ winner: 'white', termination: 'checkmate' }, 'white')).toContain('Very well played')
    expect(endingRemark({ winner: 'black', termination: 'resignation' }, 'white')).toContain('resigned')
    expect(endingRemark({ winner: null, termination: 'stalemate' }, 'white')).toContain('draw')
  })
})
