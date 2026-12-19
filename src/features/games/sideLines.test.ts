import { describe, expect, it } from 'vitest'
import type { EngineAnalysis } from '@/features/analysis/engine'
import { INITIAL_FEN } from '@/lib/chess/position'
import {
  judgeSideMove,
  linesOf,
  MAX_GAMES_WITH_LINES,
  MAX_SIDE_MOVES,
  playInLine,
  replayLine,
  viewOf,
  withLine,
  withoutGames,
  type SavedSideLines,
} from './sideLines'

/** 1. e4 e5 2. Qh5 Nc6 3. Bc4: Black to move, and Nf6?? allows Qxf7#. */
const SCHOLAR = replayLine(INITIAL_FEN, ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4']).at(-1)?.fen ?? ''

describe('replayLine', () => {
  it('replays the moves with their SAN and positions', () => {
    const moves = replayLine(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3'])
    expect(moves.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3'])
    expect(moves[1]?.fenBefore).toBe(moves[0]?.fen)
  })

  it('stops at the first move that is not legal, or not a move at all', () => {
    expect(replayLine(INITIAL_FEN, ['e2e4', 'e2e4', 'e7e5']).map((move) => move.san)).toEqual(['e4'])
    expect(replayLine(INITIAL_FEN, ['nonsense'])).toEqual([])
  })
})

describe('playInLine', () => {
  it('starts a line from the game position', () => {
    expect(playInLine([], 0, 'e2e4')).toEqual({ ucis: ['e2e4'], index: 1 })
  })

  it('steps along the line when the move is its next one', () => {
    expect(playInLine(['e2e4', 'e7e5'], 1, 'e7e5')).toEqual({ ucis: ['e2e4', 'e7e5'], index: 2 })
  })

  it('replaces what followed when another move is played', () => {
    expect(playInLine(['e2e4', 'e7e5', 'g1f3'], 1, 'c7c5')).toEqual({ ucis: ['e2e4', 'c7c5'], index: 2 })
  })

  it('takes no more moves once the line is full', () => {
    const full = Array.from({ length: MAX_SIDE_MOVES }, () => 'g1f3')
    expect(playInLine(full, MAX_SIDE_MOVES, 'g8f6')).toEqual({ ucis: full, index: MAX_SIDE_MOVES })
  })
})

describe('judgeSideMove', () => {
  const [nf6] = replayLine(SCHOLAR, ['g8f6'])
  const [qe7] = replayLine(SCHOLAR, ['d8e7'])

  it('marks a move that allows mate as a blunder, naming the better move', () => {
    if (!nf6) throw new Error('Nf6 should be legal')
    const verdict = judgeSideMove(
      nf6,
      { score: { kind: 'cp', value: 0 }, pv: ['d8e7', 'g1f3'] },
      { kind: 'mate', moves: 1, winner: 'white' },
    )
    expect(verdict).toEqual({ classification: 'blunder', best: { uci: 'd8e7', san: 'Qe7' } })
  })

  it('marks Stockfish’s own choice as best, with no better move to name', () => {
    if (!qe7) throw new Error('Qe7 should be legal')
    const verdict = judgeSideMove(
      qe7,
      { score: { kind: 'cp', value: 0 }, pv: ['d8e7'] },
      { kind: 'cp', value: 0 },
    )
    expect(verdict).toEqual({ classification: 'best', best: null })
  })
})

const analysis = (lines: EngineAnalysis['lines']): EngineAnalysis => ({
  fen: INITIAL_FEN,
  lines,
  depth: 20,
  nodes: null,
  nps: null,
  done: true,
  bestMove: null,
})

describe('viewOf', () => {
  it('reads the best line and the second choice', () => {
    expect(
      viewOf(
        analysis([
          { rank: 1, depth: 20, score: { kind: 'cp', value: 30 }, pv: ['e2e4', 'e7e5'] },
          { rank: 2, depth: 20, score: { kind: 'cp', value: 20 }, pv: ['d2d4'] },
        ]),
      ),
    ).toEqual({
      score: { kind: 'cp', value: 30 },
      pv: ['e2e4', 'e7e5'],
      second: { move: 'd2d4', score: { kind: 'cp', value: 20 } },
    })
  })

  it('has nothing to say before the first line', () => {
    expect(viewOf(null)).toBeNull()
    expect(viewOf(analysis([]))).toBeNull()
  })
})

describe('saved side lines', () => {
  it('keeps one line per position, newest game first', () => {
    let saved: SavedSideLines = []
    saved = withLine(saved, 'a', 4, ['e2e4'])
    saved = withLine(saved, 'b', 0, ['d2d4'])
    saved = withLine(saved, 'a', 6, ['g1f3'])
    expect(saved.map((entry) => entry.gameId)).toEqual(['a', 'b'])
    expect([...linesOf(saved, 'a')]).toEqual([
      [4, ['e2e4']],
      [6, ['g1f3']],
    ])
    expect(linesOf(saved, 'c').size).toBe(0)
  })

  it('removes a line saved empty, and the game once it has none', () => {
    let saved = withLine([], 'a', 4, ['e2e4'])
    saved = withLine(saved, 'a', 4, [])
    expect(saved).toEqual([])
  })

  it('keeps the newest games only', () => {
    let saved: SavedSideLines = []
    for (let game = 0; game <= MAX_GAMES_WITH_LINES; game += 1)
      saved = withLine(saved, `g${game}`, 0, ['e2e4'])
    expect(saved).toHaveLength(MAX_GAMES_WITH_LINES)
    expect(saved[0]?.gameId).toBe(`g${MAX_GAMES_WITH_LINES}`)
  })

  it('forgets deleted games', () => {
    const saved = withLine(withLine([], 'a', 0, ['e2e4']), 'b', 0, ['d2d4'])
    expect(withoutGames(saved, new Set(['a'])).map((entry) => entry.gameId)).toEqual(['b'])
  })
})
