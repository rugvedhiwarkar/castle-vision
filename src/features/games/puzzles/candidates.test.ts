import { describe, expect, it } from 'vitest'
import type { Score } from '@/features/analysis/engine'
import { INITIAL_FEN } from '@/lib/chess/position'
import type { Game, PositionEval } from '../model'
import { reviewGame } from '../review'
import { findCandidates } from './candidates'

const cp = (value: number): Score => ({ kind: 'cp', value })
const at = (score: Score, pv: string[]): PositionEval => ({ score, pv, depth: 18 })

/** 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6?? 4. Qxf7#, then the same game where White misses the mate. */
function game(playerColor: Game['playerColor'], last: { uci: string; san: string; score: Score }): Game {
  const moves = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', last.uci]
  return {
    id: 'g',
    source: 'pgn',
    url: null,
    white: { name: 'w', rating: 1340 },
    black: { name: 'b', rating: 1187 },
    playerColor,
    result: '*',
    termination: null,
    timeClass: 'rapid',
    timeControl: null,
    playedAt: 0,
    importedAt: 0,
    startFen: INITIAL_FEN,
    moves,
    sans: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', last.san],
    clocks: moves.map(() => null),
    analysis: {
      build: 'lite',
      movetimeMs: 1000,
      completedAt: 1,
      positions: [
        at(cp(30), ['e2e4']),
        at(cp(35), ['e7e5']),
        at(cp(30), ['g1f3']),
        at(cp(0), ['b8c6']),
        at(cp(10), ['f1c4']),
        at(cp(30), ['g7g6']),
        at({ kind: 'mate', moves: 1, winner: 'white' }, ['h5f7']),
        at(last.score, []),
      ],
    },
    puzzlesFoundAt: null,
    analysisWanted: true,
  }
}

const MATE = { uci: 'h5f7', san: 'Qxf7#', score: { kind: 'mate', moves: 0, winner: 'white' } as Score }
const MISSED = { uci: 'h5h4', san: 'Qh4', score: cp(0) }

describe('findCandidates', () => {
  it('turns the owner’s blunder into a puzzle set up by the move before it', () => {
    const blundered = game('black', MATE)
    const review = reviewGame(blundered)
    expect(review && findCandidates(blundered, review)).toEqual([
      {
        gameId: 'g',
        ply: 5,
        kind: 'mistake',
        player: 'black',
        setupFen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3',
        setupMove: 'f1c4',
        startFen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
        playedMove: 'g8f6',
        rating: 1190,
      },
    ])
  })

  it('marks a missed win when the owner fails to punish a blunder', () => {
    const missed = game('white', MISSED)
    const review = reviewGame(missed)
    const candidates = review ? findCandidates(missed, review) : []
    expect(candidates).toEqual([
      expect.objectContaining({ ply: 6, kind: 'missed-win', playedMove: 'h5h4', rating: 1340 }),
    ])
  })

  it('finds nothing when it cannot tell which side was the owner’s', () => {
    const unknown = game(null, MATE)
    const review = reviewGame(unknown)
    expect(review && findCandidates(unknown, review)).toEqual([])
  })
})
