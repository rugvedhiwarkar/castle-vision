import { describe, expect, it } from 'vitest'
import { createGame, playMove, resign } from '@/features/play/game'
import { gameFromMaia } from './maiaImport'

const settings = {
  opponent: 'maia',
  playerColor: 'black',
  maiaRating: 1100,
  playerRating: 1200,
  style: 'human',
} as const

function playedGame() {
  let game = createGame(settings, { id: 'g1', now: 1000 })
  for (const uci of ['e2e4', 'e7e5', 'g1f3']) game = playMove(game, uci, 2000) ?? game
  return game
}

describe('gameFromMaia', () => {
  it('imports a finished game from the owner’s side', () => {
    const game = resign(playedGame(), 5000)
    expect(gameFromMaia(game)).toEqual({
      id: 'maia:g1',
      source: 'maia',
      url: null,
      white: { name: 'Maia-3 1100', rating: 1100 },
      black: { name: 'You', rating: 1200 },
      playerColor: 'black',
      result: '1-0',
      termination: 'Resignation',
      timeClass: 'unknown',
      timeControl: null,
      playedAt: 5000,
      startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: ['e2e4', 'e7e5', 'g1f3'],
      sans: ['e4', 'e5', 'Nf3'],
      clocks: [null, null, null],
    })
  })

  it('leaves unfinished games out', () => {
    expect(gameFromMaia(playedGame())).toBeNull()
  })
})
