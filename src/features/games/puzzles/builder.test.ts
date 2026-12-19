import { describe, expect, it } from 'vitest'
import type { AnalyseOptions, EngineAnalysis, EngineLine, Score } from '@/features/analysis/engine'
import { buildPuzzle, isOnlyMove, type PuzzleEngine } from './builder'
import type { PuzzleCandidate } from './candidates'

const cp = (value: number): Score => ({ kind: 'cp', value })
const mate = (moves: number, winner: 'white' | 'black'): Score => ({ kind: 'mate', moves, winner })
const line = (rank: number, score: Score, pv: string[]): EngineLine => ({ rank, depth: 16, score, pv })

/** Answers searches from a script, in order, and records what it was asked. */
class ScriptedEngine implements PuzzleEngine {
  readonly asked: { fen: string; options: AnalyseOptions }[] = []
  readonly script: EngineLine[][]
  constructor(script: EngineLine[][]) {
    this.script = script
  }
  async analyse(fen: string, options: AnalyseOptions): Promise<EngineAnalysis> {
    this.asked.push({ fen, options })
    const lines = this.script[this.asked.length - 1] ?? []
    return { fen, lines, depth: 16, nodes: null, nps: null, done: true, bestMove: lines[0]?.pv[0] ?? null }
  }
}

/** Black to move after 1. e4 e5 2. Qh5 Nc6 3. Bc4; the game went 3... Nf6?? 4. Qxf7#. */
const SCHOLAR: PuzzleCandidate = {
  gameId: 'g1',
  ply: 5,
  kind: 'mistake',
  player: 'black',
  setupFen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3',
  setupMove: 'f1c4',
  startFen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
  playedMove: 'g8f6',
  rating: 1100,
}

/** Black to move; the knight can fork king and rook. */
const FORK: PuzzleCandidate = {
  gameId: 'g2',
  ply: 40,
  kind: 'missed-win',
  player: 'black',
  setupFen: 'r3k3/8/8/8/3n4/8/8/R2K4 w - - 0 30',
  setupMove: 'd1e1',
  startFen: 'r3k3/8/8/8/3n4/8/8/R3K3 b - - 1 30',
  playedMove: 'a8a1',
  rating: 1250,
}

describe('isOnlyMove', () => {
  it('needs a clear gap between the best and second-best move', () => {
    expect(isOnlyMove(cp(-600), cp(0), 'black')).toBe(true)
    expect(isOnlyMove(cp(-600), cp(-450), 'black')).toBe(false)
    expect(isOnlyMove(cp(30), mate(1, 'white'), 'black')).toBe(true)
  })

  it('treats a mate as unique only when the second move does not mate too', () => {
    expect(isOnlyMove(mate(2, 'white'), cp(800), 'white')).toBe(true)
    expect(isOnlyMove(mate(2, 'white'), mate(3, 'white'), 'white')).toBe(false)
  })

  it('accepts a forced move', () => {
    expect(isOnlyMove(cp(0), undefined, 'white')).toBe(true)
  })
})

describe('buildPuzzle', () => {
  it('makes a one-move defensive puzzle and stops when the next move is not unique', async () => {
    const engine = new ScriptedEngine([
      [line(1, cp(30), ['g7g6', 'h5f3', 'g8f6']), line(2, mate(1, 'white'), ['g8f6', 'h5f7'])],
      [line(1, cp(25), ['g8f6']), line(2, cp(35), ['g8h6'])],
    ])
    const puzzle = await buildPuzzle(SCHOLAR, engine, { now: 5, movetimeMs: 10 })
    expect(puzzle).toEqual({
      id: 'game:g1:5',
      gameId: 'g1',
      ply: 5,
      kind: 'mistake',
      fen: SCHOLAR.setupFen,
      moves: ['f1c4', 'g7g6'],
      rating: 1100,
      themes: expect.arrayContaining(['opening', 'oneMove', 'equality', 'defensiveMove']),
      playedMove: 'g8f6',
      createdAt: 5,
    })
    expect(engine.asked[0]?.options).toMatchObject({ multiPv: 2, limits: { movetime: 10 } })
    expect(engine.asked[1]?.fen.split(' ')[0]).toBe('r1bqkbnr/pppp1p1p/2n3p1/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR')
  })

  it('follows a line while every player move is the only good one', async () => {
    const engine = new ScriptedEngine([
      [line(1, cp(-800), ['d4c2', 'e1d2', 'c2a1']), line(2, cp(0), ['a8a1'])],
      [line(1, cp(-900), ['c2a1']), line(2, cp(-300), ['c2b4'])],
    ])
    const puzzle = await buildPuzzle(FORK, engine, { now: 1, movetimeMs: 10 })
    expect(puzzle?.moves).toEqual(['d1e1', 'd4c2', 'e1d2', 'c2a1'])
    expect(puzzle?.themes).toEqual(expect.arrayContaining(['fork', 'short', 'endgame', 'crushing']))
  })

  it('rejects positions without one clear answer', async () => {
    const twoGoodMoves = new ScriptedEngine([[line(1, cp(-800), ['d4c2']), line(2, cp(-700), ['a8a1'])]])
    expect(await buildPuzzle(FORK, twoGoodMoves, { now: 1, movetimeMs: 10 })).toBeNull()
  })

  it('rejects positions where the game move was already best, forced, or still lost', async () => {
    const played = new ScriptedEngine([[line(1, cp(-800), ['a8a1']), line(2, cp(0), ['d4c2'])]])
    expect(await buildPuzzle(FORK, played, { now: 1, movetimeMs: 10 })).toBeNull()
    const forced = new ScriptedEngine([[line(1, cp(-800), ['d4c2'])]])
    expect(await buildPuzzle(FORK, forced, { now: 1, movetimeMs: 10 })).toBeNull()
    const lost = new ScriptedEngine([[line(1, cp(500), ['d4c2']), line(2, mate(2, 'white'), ['a8a1'])]])
    expect(await buildPuzzle(FORK, lost, { now: 1, movetimeMs: 10 })).toBeNull()
  })
})
