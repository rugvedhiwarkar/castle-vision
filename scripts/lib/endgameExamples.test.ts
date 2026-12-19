import { describe, expect, it } from 'vitest'
import {
  isCourseMaterial,
  materialKey,
  outcomeOf,
  playedAtLevel,
  readPgnGames,
  sanMoves,
  throwsAway,
} from './endgameExamples.ts'

async function* linesOf(text: string): AsyncGenerator<string> {
  yield* text.split('\n')
}

const PGN = `[Event "Rated Blitz game"]
[Site "https://lichess.org/abcdefgh"]
[WhiteElo "1105"]
[BlackElo "990"]

1. e4 e5 2. Qh5?! Nc6 3. Bc4 Nf6?? 4. Qxf7# 1-0

[Event "Rated Bullet game"]
[Site "https://lichess.org/ijklmnop"]

1. d4 { [%clk 0:01:00] } 1... d5 { [%clk 0:01:00] } 0-1
`

describe('PGN games', () => {
  it('are split into tags and moves', async () => {
    const games = []
    for await (const game of readPgnGames(linesOf(PGN))) games.push(game)
    expect(games.map((game) => game.headers['Site'])).toEqual([
      'https://lichess.org/abcdefgh',
      'https://lichess.org/ijklmnop',
    ])
    expect(sanMoves(games[0]?.movetext ?? '')).toEqual(['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'])
    expect(sanMoves(games[1]?.movetext ?? '')).toEqual(['d4', 'd5'])
  })
})

describe('playedAtLevel', () => {
  const headers = { Event: 'Rated Blitz game', WhiteElo: '1100', BlackElo: '950' }

  it('needs a rated blitz, rapid or classical game with both players in the band', () => {
    expect(playedAtLevel(headers)).toBe(true)
    expect(playedAtLevel({ ...headers, Event: 'Rated Classical game' })).toBe(true)
    expect(playedAtLevel({ ...headers, BlackElo: '1350' })).toBe(false)
    expect(playedAtLevel({ ...headers, WhiteElo: '?' })).toBe(false)
    expect(playedAtLevel({ ...headers, Event: 'Rated Bullet game' })).toBe(false)
    expect(playedAtLevel({ ...headers, Event: 'Casual Blitz game' })).toBe(false)
  })
})

describe('materialKey', () => {
  it('names the stronger side first, whichever colour it is', () => {
    expect(materialKey('7R/8/8/8/3k4/4p3/r7/4K3 b - - 1 57')).toBe('KRPvKR')
    expect(materialKey('8/8/2k5/1R6/8/2KP4/8/7r w - - 3 79')).toBe('KRPvKR')
    expect(materialKey('8/8/8/2k5/8/2KP4/1p6/8 w - - 0 1')).toBe('KPvKP')
    expect(materialKey('8/8/8/2k5/8/2K5/1p6/q7 w - - 0 1')).toBe('KQPvK')
  })

  it('tells the course’s endings from the rest', () => {
    expect(isCourseMaterial('KRPvKR')).toBe(true)
    expect(isCourseMaterial('KPvK')).toBe(true)
    expect(isCourseMaterial('KPPvKP')).toBe(true)
    expect(isCourseMaterial('KRPPvKR')).toBe(false)
    expect(isCourseMaterial('KBPvK')).toBe(false)
  })
})

describe('throwsAway', () => {
  it('compares results, counting cursed wins and blessed losses as draws', () => {
    expect(outcomeOf(2)).toBe('win')
    expect(outcomeOf(1)).toBe('draw')
    expect(outcomeOf(-1)).toBe('draw')
    expect(outcomeOf(-2)).toBe('loss')
    expect(throwsAway('win', 'draw')).toBe(true)
    expect(throwsAway('draw', 'loss')).toBe(true)
    expect(throwsAway('draw', 'draw')).toBe(false)
    expect(throwsAway('loss', 'loss')).toBe(false)
  })
})
