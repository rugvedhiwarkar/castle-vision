import { describe, expect, it } from 'vitest'
import type { Score } from '@/features/analysis/engine'
import type { Game, PositionEval } from '@/features/games/model'
import type { OwnPuzzle } from '@/features/games/puzzles/model'
import { INITIAL_FEN } from '@/lib/chess/position'
import { gameInsights, phaseOf } from './insights'

const cp = (value: number): Score => ({ kind: 'cp', value })
const at = (score: Score, pv: string[] = ['a2a3']): PositionEval => ({ score, pv, depth: 14 })

/** 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6?? 4. Qxf7#: Black blunders and White converts. */
function scholar(playerColor: 'white' | 'black', clocks: (number | null)[]): Game {
  const moves = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']
  return {
    id: `scholar-${playerColor}`,
    source: 'chesscom',
    url: null,
    white: { name: 'w', rating: 1000 },
    black: { name: 'b', rating: 1000 },
    playerColor,
    result: '1-0',
    termination: null,
    timeClass: 'blitz',
    timeControl: '180',
    playedAt: 0,
    importedAt: 0,
    startFen: INITIAL_FEN,
    moves,
    sans: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'],
    clocks,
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
        at({ kind: 'mate', moves: 0, winner: 'white' }, []),
      ],
    },
    puzzlesFoundAt: 1,
    analysisWanted: true,
  }
}

const puzzle = (themes: string[]): OwnPuzzle => ({
  id: `game:x:${themes.join()}`,
  gameId: 'x',
  ply: 5,
  kind: 'mistake',
  fen: INITIAL_FEN,
  moves: ['e2e4', 'e7e5'],
  rating: 1000,
  themes,
  playedMove: 'd7d5',
  createdAt: 0,
})

describe('phaseOf', () => {
  it('splits the game into opening, middlegame and endgame', () => {
    expect(phaseOf(INITIAL_FEN, 4)).toBe('opening')
    expect(phaseOf(INITIAL_FEN, 30)).toBe('middlegame')
    expect(phaseOf('4k3/8/8/8/8/8/4P3/R3K3 w - - 0 40', 10)).toBe('endgame')
  })
})

describe('gameInsights', () => {
  it('finds where the owner loses points, under what clock, and whether they convert', () => {
    const asBlack = scholar('black', [170_000, 175_000, 160_000, 150_000, 140_000, 20_000, 130_000])
    const insights = gameInsights([asBlack], [puzzle(['fork', 'short', 'opening']), puzzle(['fork', 'pin'])])
    expect(insights.gamesAnalysed).toBe(1)
    const opening = insights.phases.find((phase) => phase.phase === 'opening')
    expect(opening).toMatchObject({ moves: 3, errors: 1 })
    expect(opening?.averageLoss).toBeGreaterThan(10)
    // Too few moves in any phase to name a weakest one.
    expect(insights.weakestPhase).toBeNull()
    expect(insights.missedThemes).toEqual([
      { theme: 'fork', count: 2 },
      { theme: 'pin', count: 1 },
    ])
    // The blunder came with 20 seconds left of 3 minutes.
    expect(insights.timeTrouble).toEqual({ errors: 1, inTimeTrouble: 1 })
    expect(insights.conversion).toEqual({ winningGames: 0, won: 0 })
  })

  it('counts a winning position that was won as converted', () => {
    const insights = gameInsights([scholar('white', [null, null, null, null, null, null, null])], [])
    expect(insights.conversion).toEqual({ winningGames: 1, won: 1 })
    expect(insights.timeTrouble).toBeNull()
  })

  it('ignores games whose side or analysis is unknown', () => {
    const unknown = { ...scholar('white', []), playerColor: null }
    const unanalysed = { ...scholar('white', []), analysis: null }
    expect(gameInsights([unknown, unanalysed], [])).toMatchObject({
      gamesAnalysed: 0,
      weakestPhase: null,
      timeTrouble: null,
      conversion: null,
    })
  })
})
