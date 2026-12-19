import { describe, expect, it, vi } from 'vitest'
import type { EngineAnalysis, EngineLine } from '@/features/analysis/engine'
import { INITIAL_FEN } from '@/lib/chess/position'
import {
  askFacts,
  asksAboutThreats,
  gatherFacts,
  namedMoves,
  passedFen,
  templateAnswer,
  type Analyse,
  type AskPosition,
  type GatheredFacts,
} from './askViktor'
import { replayLine } from './sideLines'

/** 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6??: White to move, and Qxf7 is mate. */
const AFTER_NF6 = replayLine(INITIAL_FEN, ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6']).at(-1)?.fen ?? ''

const POSITION: AskPosition = {
  fen: AFTER_NF6,
  owner: 'black',
  last: {
    san: 'Nf6',
    by: 'black',
    mark: 'blunder',
    better: { san: 'g6', line: ['g6', 'Qf3', 'Nf6'] },
    comment: 'This changes the game. g6 was best.',
  },
}

const line = (pv: string[], cp: number): EngineLine => ({
  rank: 1,
  depth: 16,
  score: { kind: 'cp', value: cp },
  pv,
})
const analysis = (fen: string, lines: EngineLine[]): EngineAnalysis => ({
  fen,
  lines,
  depth: 16,
  nodes: null,
  nps: null,
  done: true,
  bestMove: null,
})

describe('passedFen', () => {
  it('hands the move to the other side, with no en passant square', () => {
    expect(passedFen('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2')).toBe(
      'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2',
    )
  })

  it('does not pass out of check', () => {
    const check = replayLine(INITIAL_FEN, ['f2f3', 'e7e5', 'g2g4', 'd8h4']).at(-1)?.fen ?? ''
    expect(passedFen(check)).toBeNull()
  })
})

describe('namedMoves', () => {
  it('finds the legal moves a question names, as the position writes them', () => {
    expect(namedMoves('What about Qxf7 or Bxf7+? And Nf3?', AFTER_NF6)).toEqual(['Qxf7#', 'Bxf7+', 'Nf3'])
  })

  it('ignores moves that are not legal here', () => {
    expect(namedMoves('Why not Qe7 or Ke2e4?', AFTER_NF6)).toEqual([])
  })
})

describe('asksAboutThreats', () => {
  it('spots questions about threats', () => {
    expect(asksAboutThreats('What does the side that just moved threaten?')).toBe(true)
    expect(asksAboutThreats('Is my king in danger?')).toBe(true)
    expect(asksAboutThreats('What is the plan?')).toBe(false)
  })
})

describe('gatherFacts', () => {
  it('searches the position, the threat when asked, and each move named', async () => {
    const analyse = vi.fn<Analyse>(async (fen) =>
      // Here Qxf7 mates; if White passed, Black's knight would take the queen; after Bxf7+, Ke7.
      analysis(
        fen,
        fen === AFTER_NF6
          ? [line(['h5f7'], 10_000)]
          : fen === passedFen(AFTER_NF6)
            ? [line(['f6h5'], -900)]
            : [line(['e8e7'], 0)],
      ),
    )
    const facts = await gatherFacts(POSITION, 'What does Black threaten after Bxf7+?', analyse)
    expect(facts.lines).toEqual([{ sans: ['Qxf7#'], score: { kind: 'cp', value: 10_000 } }])
    expect(facts.threat?.sans).toEqual(['Nxh5'])
    expect(facts.named).toEqual([{ san: 'Bxf7+', reply: ['Ke7'], score: { kind: 'cp', value: 0 } }])
    expect(analyse).toHaveBeenCalledTimes(3)
  })

  it('skips the threat search for other questions', async () => {
    const analyse = vi.fn<Analyse>(async (fen) => analysis(fen, [line(['h5f7'], 10_000)]))
    const facts = await gatherFacts(POSITION, 'What is the plan?', analyse)
    expect(facts.threat).toBeNull()
    expect(analyse).toHaveBeenCalledTimes(1)
  })
})

const GATHERED: GatheredFacts = {
  lines: [{ sans: ['Qxf7#'], score: { kind: 'mate', moves: 1, winner: 'white' } }],
  threat: null,
  named: [{ san: 'Nf3', reply: ['O-O'], score: { kind: 'cp', value: 120 } }],
}

describe('askFacts', () => {
  it('sends the review’s verdict, Stockfish’s lines and the named moves', () => {
    const { facts, allowedMoves } = askFacts(POSITION, GATHERED)
    expect(facts).toMatchObject({
      sideToMove: 'White',
      player: 'Black',
      lastMove: { move: 'Nf6', playedBy: 'Black', mark: 'Blunder', better: 'g6' },
      lines: [{ moves: ['Qxf7#'], score: '#1' }],
      namedMoves: [{ move: 'Nf3', reply: ['O-O'], score: '+1.20' }],
    })
    expect(allowedMoves).toEqual(['Nf6', 'g6', 'Qf3', 'Qxf7#', 'Nf3', 'O-O'])
  })
})

describe('templateAnswer', () => {
  it('answers the quick questions from the facts', () => {
    expect(templateAnswer('why', POSITION, GATHERED)).toBe('Nf6: This changes the game. g6 was best.')
    expect(templateAnswer('best', POSITION, GATHERED)).toBe('g6 was better than Nf6, with Qf3 Nf6 to follow.')
    expect(templateAnswer('plan', POSITION, GATHERED)).toBe('Stockfish’s plan for White here: Qxf7# (#1).')
  })

  it('names the threat, or has nothing to say without one', () => {
    const threat: GatheredFacts = {
      ...GATHERED,
      threat: { sans: ['Bxf2+', 'Kxf2'], score: { kind: 'cp', value: 0 } },
    }
    expect(templateAnswer('threat', POSITION, threat)).toBe(
      'If Black could move again, Stockfish would play Bxf2+, then Kxf2. Keep that in mind before you move.',
    )
    expect(templateAnswer('threat', POSITION, GATHERED)).toBeNull()
    expect(templateAnswer('why', { ...POSITION, last: null }, GATHERED)).toBeNull()
  })
})
