import { describe, expect, it } from 'vitest'
import type { Game, PositionEval } from '@/features/games/model'
import type { OpeningNames } from '@/features/openings/openingNames'
import type { Round } from '@/features/tactics/trainer/persistence'
import { createSet, recordAttempt } from '@/features/woodpecker/model'
import { INITIAL_FEN, positionKey } from '@/lib/chess/position'
import { seededRng } from '@/lib/random'
import { gameStats, latestRatings, openingOfGame, puzzleStats, woodpeckerStats } from './summary'

const DAY = 86_400_000
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

/** Names only 1. e4. */
const NAMES: OpeningNames = {
  at: (fen) =>
    positionKey(fen) === positionKey(AFTER_E4) ? { eco: 'B00', name: "King's Pawn Game" } : undefined,
  source: 'test',
}

const cp = (value: number): PositionEval => ({ score: { kind: 'cp', value }, pv: ['g1f3'], depth: 12 })

function game(id: string, overrides: Partial<Game>): Game {
  return {
    id,
    source: 'pgn',
    url: null,
    white: { name: 'me', rating: 1100 },
    black: { name: 'them', rating: 1100 },
    playerColor: 'white',
    result: '1-0',
    termination: null,
    timeClass: 'rapid',
    timeControl: null,
    playedAt: 0,
    importedAt: 0,
    startFen: INITIAL_FEN,
    moves: ['e2e4', 'e7e5'],
    sans: ['e4', 'e5'],
    clocks: [null, null],
    analysis: null,
    puzzlesFoundAt: null,
    analysisWanted: true,
    ...overrides,
  }
}

describe('gameStats', () => {
  it('scores games by speed and opening and averages the owner’s accuracy', () => {
    const analysed = game('a', {
      playedAt: 2,
      analysis: { build: 'lite', movetimeMs: 1000, completedAt: 1, positions: [cp(20), cp(20), cp(20)] },
    })
    const lost = game('b', {
      playedAt: 1,
      result: '0-1',
      timeClass: 'blitz',
      moves: ['d2d4'],
      sans: ['d4'],
      clocks: [null],
    })
    const unknownSide = game('c', { playerColor: null })
    const unfinished = game('d', { result: '*' })
    const stats = gameStats([analysed, lost, unknownSide, unfinished], (entry) => openingOfGame(entry, NAMES))

    expect(stats.played).toBe(2)
    expect(stats.analysed).toBe(1)
    expect(stats.overall).toEqual({ played: 2, wins: 1, draws: 0, losses: 1, score: 0.5 })
    expect(stats.averageAccuracy).toBe(100)
    expect(stats.accuracyTrend).toEqual([{ at: 2, accuracy: 100 }])
    expect(stats.blundersPerGame).toBe(0)
    expect(stats.byTimeClass).toEqual([
      { timeClass: 'blitz', played: 1, wins: 0, draws: 0, losses: 1, score: 0 },
      { timeClass: 'rapid', played: 1, wins: 1, draws: 0, losses: 0, score: 1 },
    ])
    expect(stats.byOpening).toEqual([
      { eco: 'B00', name: "King's Pawn Game", played: 1, wins: 1, draws: 0, losses: 0, score: 1 },
    ])
  })

  it('copes with no games and no opening names', () => {
    const stats = gameStats([], () => null)
    expect(stats).toMatchObject({ played: 0, averageAccuracy: null, byOpening: [], byTimeClass: [] })
    expect(gameStats([game('a', {})], () => null).byOpening).toEqual([])
  })
})

const round = (at: number, rating: number, solved = true): Round => ({
  puzzleId: String(at),
  at,
  solved,
  puzzleRating: 1000,
  rating,
  ms: 1000,
})

describe('puzzleStats', () => {
  const now = 100 * DAY

  it('measures the rating change over the last 30 days from the rating before them', () => {
    // Newest first, as stored.
    const history = [round(now - DAY, 1250), round(now - 10 * DAY, 1200, false), round(now - 40 * DAY, 1150)]
    expect(puzzleStats(1250, history, now)).toEqual({
      rating: 1250,
      attempted: 3,
      solveRate: 2 / 3,
      change30d: 100,
    })
  })

  it('has nothing to compare without recent rounds', () => {
    expect(puzzleStats(1500, [round(now - 40 * DAY, 1500)], now).change30d).toBeNull()
    expect(puzzleStats(1500, [], now)).toEqual({
      rating: 1500,
      attempted: 0,
      solveRate: null,
      change30d: null,
    })
  })
})

describe('woodpeckerStats', () => {
  it('counts solved puzzles and describes the current set', () => {
    const refs = Array.from({ length: 3 }, (_, i) => ({ id: `p${i}`, rating: 1000, themes: [] }))
    let set = createSet(
      refs,
      { name: 'Forks', size: 3, ratingRange: [900, 1100] },
      { rng: seededRng(1), now: 0, id: 's' },
    )
    set = recordAttempt(set, { solved: true, ms: 1000 }, 1)
    set = recordAttempt(set, { solved: false, ms: 1000 }, 2)
    expect(woodpeckerStats([set])).toEqual({
      sets: 1,
      cyclesCompleted: 0,
      puzzlesSolved: 1,
      current: { name: 'Forks', cycle: 1, of: 7, done: 2, total: 3, accuracy: 50 },
    })
    expect(woodpeckerStats([])).toEqual({ sets: 0, cyclesCompleted: 0, puzzlesSolved: 0, current: null })
  })
})

describe('latestRatings', () => {
  it('takes the owner’s rating from the newest game at each speed, ignoring Maia games', () => {
    const games = [
      game('old', { playedAt: 1, white: { name: 'me', rating: 1000 } }),
      game('new', { playedAt: 2, white: { name: 'me', rating: 1050 } }),
      game('blitz', {
        playedAt: 3,
        timeClass: 'blitz',
        playerColor: 'black',
        black: { name: 'me', rating: 900 },
      }),
      game('maia', { playedAt: 4, source: 'maia', white: { name: 'You', rating: 1500 } }),
    ]
    expect(latestRatings(games)).toEqual([
      { timeClass: 'blitz', rating: 900, at: 3 },
      { timeClass: 'rapid', rating: 1050, at: 2 },
    ])
  })
})
