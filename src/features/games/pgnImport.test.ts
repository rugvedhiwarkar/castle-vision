import { describe, expect, it } from 'vitest'
import { INITIAL_FEN } from '@/lib/chess/position'
import {
  GameImportError,
  fingerprint,
  gameFromPgn,
  gamesFromPgnText,
  ownerColor,
  parseClock,
  playedAtOf,
  splitPgn,
  timeClassOf,
} from './pgnImport'

/** Shaped like a Chess.com export: clock comments and "1..." move numbers for Black. */
const CHESSCOM_STYLE = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.11.03"]
[White "alice_k"]
[Black "BobTheRook"]
[Result "0-1"]
[UTCDate "2026.11.03"]
[UTCTime "15:15:10"]
[WhiteElo "1104"]
[BlackElo "1187"]
[TimeControl "600"]
[Termination "BobTheRook won by checkmate"]
[Link "https://www.chess.com/game/live/1"]

1. f3 {[%clk 0:09:58.7]} 1... e5 {[%clk 0:09:59]} 2. g4 {[%clk 0:09:50.2]} 2... Qh4# {[%clk 0:09:57.1]} 0-1`

const LICHESS_STYLE = `[Event "Rated rapid game"]
[Site "https://lichess.org/abcdefgh"]
[Date "2026.10.01"]
[White "carol"]
[Black "dave"]
[Result "1/2-1/2"]
[TimeControl "600+5"]

1. e4 e5 2. Nf3 Nc6 1/2-1/2`

describe('splitPgn', () => {
  it('splits a file at each header section, whatever the line endings', () => {
    const file = `﻿${CHESSCOM_STYLE}\r\n\r\n${LICHESS_STYLE}\n\n\n`
    expect(splitPgn(file)).toHaveLength(2)
  })

  it('keeps a single game whole, comments and all', () => {
    expect(splitPgn(CHESSCOM_STYLE)).toEqual([CHESSCOM_STYLE])
  })
})

describe('parseClock', () => {
  it('reads hours, minutes and seconds with tenths', () => {
    expect(parseClock('0:09:58.7')).toBe(598_700)
    expect(parseClock('1:00:00')).toBe(3_600_000)
    expect(parseClock('2:05')).toBe(125_000)
  })

  it('returns null for anything else', () => {
    expect(parseClock(undefined)).toBeNull()
    expect(parseClock('soon')).toBeNull()
  })
})

describe('timeClassOf', () => {
  it("estimates a game's speed from base time and increment", () => {
    expect(timeClassOf('60')).toBe('bullet')
    expect(timeClassOf('120+1')).toBe('bullet')
    expect(timeClassOf('180+2')).toBe('blitz')
    expect(timeClassOf('600')).toBe('rapid')
    expect(timeClassOf('900+10')).toBe('rapid')
    expect(timeClassOf('1800+30')).toBe('classical')
    expect(timeClassOf('1/259200')).toBe('daily')
    expect(timeClassOf('-')).toBe('unknown')
    expect(timeClassOf(undefined)).toBe('unknown')
  })
})

describe('playedAtOf', () => {
  it('prefers the UTC date and time', () => {
    expect(playedAtOf({ UTCDate: '2026.11.03', UTCTime: '15:15:10', Date: '2026.11.04' })).toBe(
      Date.UTC(2026, 10, 3, 15, 15, 10),
    )
  })

  it('falls back to the date alone, and to 0 when unknown', () => {
    expect(playedAtOf({ Date: '2026.10.01' })).toBe(Date.UTC(2026, 9, 1))
    expect(playedAtOf({ Date: '????.??.??' })).toBe(0)
  })
})

describe('ownerColor', () => {
  it('finds the owner by name, ignoring case', () => {
    expect(ownerColor('alice_k', 'BobTheRook', ['bobtherook'])).toBe('black')
    expect(ownerColor('Alice_K', 'BobTheRook', [' alice_k '])).toBe('white')
  })

  it('gives up when neither or both names match', () => {
    expect(ownerColor('alice_k', 'BobTheRook', ['zed'])).toBeNull()
    expect(ownerColor('same', 'same', ['same'])).toBeNull()
    expect(ownerColor('alice_k', 'BobTheRook', [''])).toBeNull()
  })
})

describe('gameFromPgn', () => {
  it('replays the moves and keeps the clocks and headers', () => {
    const game = gameFromPgn(CHESSCOM_STYLE, { source: 'chesscom', ownerNames: ['alice_k'] })
    expect(game).toMatchObject({
      source: 'chesscom',
      url: 'https://www.chess.com/game/live/1',
      white: { name: 'alice_k', rating: 1104 },
      black: { name: 'BobTheRook', rating: 1187 },
      playerColor: 'white',
      result: '0-1',
      termination: 'BobTheRook won by checkmate',
      timeClass: 'rapid',
      timeControl: '600',
      playedAt: Date.UTC(2026, 10, 3, 15, 15, 10),
      startFen: INITIAL_FEN,
      moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'],
      sans: ['f3', 'e5', 'g4', 'Qh4#'],
      clocks: [598_700, 599_000, 590_200, 597_100],
    })
    expect(game.id).toMatch(/^pgn:/)
  })

  it('uses a given id and time class, and the Site header as a link', () => {
    const game = gameFromPgn(LICHESS_STYLE, {
      source: 'pgn',
      id: 'site:42',
      ownerNames: [],
      timeClass: 'blitz',
    })
    expect(game).toMatchObject({ id: 'site:42', url: 'https://lichess.org/abcdefgh', timeClass: 'blitz' })
    expect(game.clocks).toEqual([null, null, null, null])
    expect(game.playerColor).toBeNull()
  })

  it('gives the same game the same id', () => {
    const a = gameFromPgn(LICHESS_STYLE, { source: 'pgn', ownerNames: [] })
    const b = gameFromPgn(`${LICHESS_STYLE}\n`, { source: 'pgn', ownerNames: ['carol'] })
    expect(a.id).toBe(b.id)
  })

  it('starts from a set-up position', () => {
    const pgn = `[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 Kd7 *`
    const game = gameFromPgn(pgn, { source: 'pgn', ownerNames: [] })
    expect(game.startFen).toBe('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1')
    expect(game.moves).toEqual(['e2e4', 'e8d7'])
    expect(game.result).toBe('*')
  })

  it('ignores variations and keeps the main line', () => {
    const game = gameFromPgn('1. e4 (1. d4 d5) 1... c5 2. Nf3 *', { source: 'pgn', ownerNames: [] })
    expect(game.sans).toEqual(['e4', 'c5', 'Nf3'])
  })

  it('names the first illegal move', () => {
    expect(() => gameFromPgn('1. e4 e5 2. Ke3 *', { source: 'pgn', ownerNames: [] })).toThrow(
      new GameImportError('Move 2 (Ke3) is not legal in this game.'),
    )
  })

  it('rejects unreadable text and a bad starting position', () => {
    expect(() => gameFromPgn('1. e4 {unclosed', { source: 'pgn', ownerNames: [] })).toThrow(GameImportError)
    expect(() =>
      gameFromPgn('[SetUp "1"]\n[FEN "nonsense"]\n\n1. e4 *', { source: 'pgn', ownerNames: [] }),
    ).toThrow('starting position')
  })
})

describe('gamesFromPgnText', () => {
  it('imports the good games and reports the bad ones', () => {
    const text = [
      CHESSCOM_STYLE,
      '[Event "Broken"]\n\n1. e4 e5 2. Ke3 *',
      '[Event "Empty"]\n\n*',
      LICHESS_STYLE,
    ].join('\n\n')
    const { games, errors } = gamesFromPgnText(text, ['dave'])
    expect(games.map((game) => game.white.name)).toEqual(['alice_k', 'carol'])
    expect(games[1]?.playerColor).toBe('black')
    expect(errors).toEqual(['Game 2: Move 2 (Ke3) is not legal in this game.', 'Game 3 has no moves.'])
  })
})

describe('fingerprint', () => {
  it('is stable and tells texts apart', () => {
    expect(fingerprint('abc')).toBe(fingerprint('abc'))
    expect(fingerprint('abc')).not.toBe(fingerprint('abd'))
  })
})
