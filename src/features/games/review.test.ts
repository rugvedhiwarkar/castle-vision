import { describe, expect, it } from 'vitest'
import type { Score } from '@/features/analysis/engine'
import { INITIAL_FEN } from '@/lib/chess/position'
import type { Game, PositionEval } from './model'
import {
  analysisProgress,
  gameAccuracies,
  judge,
  moveAccuracy,
  positionsOf,
  reviewGame,
  summarizeGame,
  whiteWinPercent,
} from './review'

const cp = (value: number): Score => ({ kind: 'cp', value })
const mate = (moves: number, winner: 'white' | 'black'): Score => ({ kind: 'mate', moves, winner })
const at = (score: Score, pv: string[] = []): PositionEval => ({ score, pv, depth: 18 })

/** 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6?? 4. Qxf7# */
const MOVES = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']
const SANS = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#']

function game(positions: (PositionEval | null)[]): Game {
  return {
    id: 'g',
    source: 'pgn',
    url: null,
    white: { name: 'w', rating: null },
    black: { name: 'b', rating: null },
    playerColor: 'black',
    result: '1-0',
    termination: null,
    timeClass: 'blitz',
    timeControl: '180',
    playedAt: 0,
    importedAt: 0,
    startFen: INITIAL_FEN,
    moves: MOVES,
    sans: SANS,
    clocks: MOVES.map(() => null),
    analysis: { build: 'lite', movetimeMs: 1000, positions, completedAt: 1 },
    puzzlesFoundAt: null,
    analysisWanted: true,
  }
}

const SCHOLAR = [
  at(cp(30), ['e2e4']),
  at(cp(35), ['e7e5']),
  at(cp(30), ['g1f3']),
  at(cp(0), ['b8c6']),
  at(cp(10), ['f1c4']),
  at(cp(30), ['g7g6']),
  at(mate(1, 'white'), ['h5f7']),
  at(mate(0, 'white')),
]

describe('judge', () => {
  it('grades the loss of winning chances from the mover’s side', () => {
    // As on Lichess: about a pawn lost from equality is an inaccuracy, two pawns a blunder.
    expect(judge(cp(0), cp(-40), 'white')).toBeNull()
    expect(judge(cp(0), cp(-100), 'white')).toBe('inaccuracy')
    expect(judge(cp(0), cp(-150), 'white')).toBe('mistake')
    expect(judge(cp(0), cp(-250), 'white')).toBe('blunder')
    expect(judge(cp(600), cp(500), 'white')).toBeNull()
    expect(judge(cp(0), cp(500), 'black')).toBe('blunder')
  })

  it('treats mates as certain results', () => {
    expect(judge(mate(3, 'white'), mate(5, 'white'), 'white')).toBeNull()
    expect(judge(mate(3, 'white'), cp(200), 'white')).toBe('blunder')
    expect(judge(cp(900), mate(2, 'black'), 'white')).toBe('blunder')
  })
})

describe('moveAccuracy', () => {
  it('is 100 for a move that keeps or improves the position', () => {
    expect(moveAccuracy(50, 50)).toBe(100)
    expect(moveAccuracy(50, 60)).toBe(100)
  })

  it('falls as winning chances are lost', () => {
    expect(moveAccuracy(50, 45)).toBeCloseTo(80.8, 1)
    expect(moveAccuracy(80, 20)).toBeLessThan(10)
    expect(moveAccuracy(100, 0)).toBe(0)
  })
})

describe('gameAccuracies', () => {
  it('gives a flawless side full marks', () => {
    expect(gameAccuracies([50, 50, 50, 50], 'white')).toEqual({ white: 100, black: 100 })
  })

  it('punishes the side that lost ground', () => {
    // White gives away ground on both of their moves; Black barely does.
    const { white, black } = gameAccuracies([50, 30, 31, 10, 12], 'white')
    expect(white).toBeLessThan(70)
    expect(black).toBeGreaterThan(90)
  })

  it('handles games that start with Black to move and games without moves', () => {
    expect(gameAccuracies([50, 20], 'black')).toEqual({ white: null, black: 100 })
    expect(gameAccuracies([50], 'white')).toEqual({ white: null, black: null })
  })
})

describe('reviewGame', () => {
  it('flags the blunder, names the best move and counts per side', () => {
    const review = reviewGame(game(SCHOLAR))
    expect(review).not.toBeNull()
    const blunder = review?.moves[5]
    expect(blunder).toMatchObject({
      ply: 6,
      color: 'black',
      san: 'Nf6',
      judgement: 'blunder',
      best: { uci: 'g7g6', san: 'g6' },
    })
    expect(review?.moves[6]).toMatchObject({ san: 'Qxf7#', best: null, judgement: null })
    expect(review?.counts).toEqual({
      white: { inaccuracy: 0, mistake: 0, blunder: 0 },
      black: { inaccuracy: 0, mistake: 0, blunder: 1 },
    })
    expect(review?.whiteWinPercents).toHaveLength(8)
    expect(review?.whiteWinPercents.at(-1)).toBe(100)
    expect(review?.accuracy.white).toBeGreaterThan(review?.accuracy.black ?? 100)
  })

  it('marks every move, with theory as book until the game leaves it', () => {
    const fens = positionsOf({ startFen: INITIAL_FEN, moves: MOVES })
    // e4, e5 and (pretend) Bc4 are theory; Bc4 comes after Qh5 left the book, so it is not.
    const theory = new Set([fens[1], fens[2], fens[5]])
    const review = reviewGame(game(SCHOLAR), { isBook: (fen) => theory.has(fen) })
    expect(review?.moves.map((move) => move.classification)).toEqual([
      'book',
      'book',
      'good',
      'best',
      'best',
      'blunder',
      'best',
    ])
    expect(review?.classifications.black).toMatchObject({ book: 1, best: 1, blunder: 1, great: 0 })
    expect(reviewGame(game(SCHOLAR))?.moves[0]?.classification).toBe('best')
  })

  it('waits until every position is analysed', () => {
    expect(reviewGame(game([...SCHOLAR.slice(0, 7), null]))).toBeNull()
    expect(reviewGame({ ...game(SCHOLAR), analysis: null })).toBeNull()
  })
})

describe('helpers', () => {
  it('lists every position of the game', () => {
    expect(positionsOf({ startFen: INITIAL_FEN, moves: MOVES })).toHaveLength(8)
  })

  it('reports analysis progress', () => {
    expect(analysisProgress(game([...SCHOLAR.slice(0, 4), null, null, null, null]))).toBe(0.5)
    expect(analysisProgress({ moves: MOVES, analysis: null })).toBe(0)
  })

  it('turns scores into White’s winning percentage', () => {
    expect(whiteWinPercent(cp(0))).toBe(50)
    expect(whiteWinPercent(mate(2, 'black'))).toBe(0)
  })
})

describe('summarizeGame', () => {
  it('gives the same accuracy and counts as the full review, without replaying the game', () => {
    const summary = summarizeGame(game(SCHOLAR))
    const review = reviewGame(game(SCHOLAR))
    expect(summary?.accuracy).toEqual(review?.accuracy)
    expect(summary?.counts).toEqual(review?.counts)
    expect(summary?.whiteWinPercents).toEqual(review?.whiteWinPercents)
    expect(summary?.moves.map((move) => [move.ply, move.color, move.judgement])).toEqual(
      review?.moves.map((move) => [move.ply, move.color, move.judgement]),
    )
  })

  it('waits for a complete analysis', () => {
    expect(summarizeGame(game([...SCHOLAR.slice(0, 7), null]))).toBeNull()
    expect(summarizeGame({ ...game(SCHOLAR), analysis: null })).toBeNull()
  })
})
