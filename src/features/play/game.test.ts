import { describe, expect, it } from 'vitest'
import {
  agreeDraw,
  canOfferDraw,
  createGame,
  declineDraw,
  isLegalLine,
  isPlayersTurn,
  playerScore,
  playMove,
  replay,
  resign,
  resultOf,
  takeBack,
  takebackPlies,
  toPgn,
  type Game,
  type GameSettings,
} from './game'

const SETTINGS: GameSettings = {
  opponent: 'maia',
  playerColor: 'white',
  maiaRating: 1300,
  playerRating: 1200,
  style: 'human',
}
const T0 = Date.UTC(2026, 10, 6, 12)

const newGame = (overrides: Partial<GameSettings> = {}) =>
  createGame({ ...SETTINGS, ...overrides }, { id: 'g1', now: T0 })

function playAll(game: Game, moves: readonly string[]): Game {
  return moves.reduce((current, uci) => {
    const next = playMove(current, uci, T0 + 1000)
    if (!next) throw new Error(`illegal: ${uci}`)
    return next
  }, game)
}

const FOOLS_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4']

describe('replay', () => {
  it('derives positions and SAN', () => {
    const timeline = replay(['e2e4', 'e7e5', 'g1f3'])
    expect(timeline.fens).toHaveLength(4)
    expect(timeline.sans).toEqual(['e4', 'e5', 'Nf3'])
    expect(timeline.ending).toBeNull()
  })

  it('detects how a game ended on the board', () => {
    expect(replay(FOOLS_MATE).ending).toEqual({ winner: 'black', termination: 'checkmate' })
    const repetition = ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']
    expect(replay(repetition).ending).toEqual({ winner: null, termination: 'threefold-repetition' })
  })

  it('rejects illegal moves and moves after the end', () => {
    expect(() => replay(['e2e5'])).toThrow('Invalid move')
    expect(isLegalLine(['e2e4'])).toBe(true)
    expect(isLegalLine([...FOOLS_MATE, 'e2e4'])).toBe(false)
  })
})

describe('playMove', () => {
  it('appends legal moves and refuses illegal ones', () => {
    const game = newGame()
    expect(playMove(game, 'e2e5', T0)).toBeNull()
    expect(playMove(game, 'e2e4', T0)?.moves).toEqual(['e2e4'])
  })

  it('finishes the game on checkmate', () => {
    const game = playAll(newGame(), FOOLS_MATE)
    expect(game.outcome).toEqual({ winner: 'black', termination: 'checkmate' })
    expect(game.endedAt).toBe(T0 + 1000)
    expect(playMove(game, 'e2e4', T0)).toBeNull()
    expect(playerScore(game)).toBe(0)
  })
})

describe('takeBack', () => {
  it('removes the player’s move and Maia’s reply', () => {
    const game = playAll(newGame(), ['e2e4', 'e7e5'])
    expect(isPlayersTurn(game)).toBe(true)
    expect(takebackPlies(game)).toBe(2)
    const back = takeBack(game)
    expect(back.moves).toEqual([])
    expect(back.takebacks).toBe(1)
  })

  it('removes only the player’s move while Maia is thinking', () => {
    const game = playAll(newGame(), ['e2e4'])
    expect(takeBack(game).moves).toEqual([])
  })

  it('cannot undo Maia’s first move when the player is Black', () => {
    const game = playAll(newGame({ playerColor: 'black' }), ['e2e4'])
    expect(takebackPlies(game)).toBe(0)
    expect(takeBack(game)).toBe(game)
  })

  it('is unavailable once the game is over', () => {
    expect(takebackPlies(playAll(newGame(), FOOLS_MATE))).toBe(0)
  })

  it('forgets a declined draw offer that is undone', () => {
    const offered = declineDraw(playAll(newGame(), ['e2e4', 'e7e5']))
    expect(offered.drawOfferedAt).toBe(2)
    expect(takeBack(offered).drawOfferedAt).toBeNull()
  })
})

describe('resign and draws', () => {
  it('resigning gives Maia the win', () => {
    const game = resign(playAll(newGame(), ['e2e4']), T0 + 5)
    expect(game.outcome).toEqual({ winner: 'black', termination: 'resignation' })
    expect(resultOf(game.outcome)).toBe('0-1')
  })

  it('allows one draw offer per position', () => {
    const game = playAll(newGame(), ['e2e4', 'e7e5'])
    expect(canOfferDraw(game)).toBe(true)
    const declined = declineDraw(game)
    expect(canOfferDraw(declined)).toBe(false)
    const later = playAll(declined, ['g1f3', 'b8c6'])
    expect(canOfferDraw(later)).toBe(true)
  })

  it('records an agreed draw', () => {
    const game = agreeDraw(playAll(newGame(), ['e2e4', 'e7e5']), T0)
    expect(resultOf(game.outcome)).toBe('1/2-1/2')
    expect(playerScore(game)).toBe(0.5)
  })
})

describe('toPgn', () => {
  it('writes standard headers and the result', () => {
    const pgn = toPgn(resign(playAll(newGame({ playerColor: 'black' }), ['e2e4', 'c7c5']), T0))
    expect(pgn).toContain('[White "Maia-3 1300"]')
    expect(pgn).toContain('[Black "You"]')
    expect(pgn).toContain('[WhiteElo "1300"]')
    expect(pgn).toContain('[Result "1-0"]')
    expect(pgn).toContain('[Termination "Resignation"]')
    expect(pgn).toMatch(/1\. e4 c5 1-0$/)
  })

  it('marks unfinished games', () => {
    expect(toPgn(playAll(newGame(), ['d2d4']))).toMatch(/1\. d4 \*$/)
  })
})
