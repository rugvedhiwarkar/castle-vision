import { describe, expect, it } from 'vitest'
import type { Game, Outcome } from './game'
import { MIN_GAMES_FOR_PERFORMANCE, overallRecord, recordByRating } from './stats'

let nextId = 0
const game = (maiaRating: number, outcome: Outcome | null): Game => ({
  id: `game-${nextId++}`,
  opponent: 'maia',
  startedAt: 0,
  endedAt: outcome ? 1 : null,
  playerColor: 'white',
  maiaRating,
  playerRating: 1200,
  style: 'human',
  moves: [],
  takebacks: 0,
  drawOfferedAt: null,
  outcome,
})

const WIN: Outcome = { winner: 'white', termination: 'checkmate' }
const LOSS: Outcome = { winner: 'black', termination: 'resignation' }
const DRAW: Outcome = { winner: null, termination: 'stalemate' }

describe('recordByRating', () => {
  it('groups results per Maia rating, weakest first', () => {
    const records = recordByRating([game(1400, LOSS), game(1200, WIN), game(1200, DRAW), game(1400, null)])
    expect(records).toEqual([
      { maiaRating: 1200, played: 2, wins: 1, draws: 1, losses: 0, score: 0.75 },
      { maiaRating: 1400, played: 1, wins: 0, draws: 0, losses: 1, score: 0 },
    ])
  })
})

describe('overallRecord', () => {
  it('withholds a performance rating until enough games are played', () => {
    expect(overallRecord([game(1200, WIN)]).performance).toBeNull()
  })

  it('computes performance by the algorithm of 400', () => {
    const games = [...Array.from({ length: 3 }, () => game(1200, WIN)), game(1400, LOSS), game(1400, DRAW)]
    expect(games.length).toBeGreaterThanOrEqual(MIN_GAMES_FOR_PERFORMANCE)
    // Average 1280, (3 wins − 1 loss) / 5 × 400 = +160.
    expect(overallRecord(games)).toMatchObject({ played: 5, wins: 3, draws: 1, losses: 1, performance: 1440 })
  })
})
