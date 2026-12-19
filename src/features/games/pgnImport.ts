import { INITIAL_FEN, applySan, sideToMove } from '@/lib/chess/position'
import { parsePgn, type PgnNode } from '@/lib/chess/pgn'
import type { Color } from '@/lib/chess/square'
import { toUci } from '@/lib/chess/uci'
import { RESULTS, type GameSource, type ImportedGame, type Result, type TimeClass } from './model'

/**
 * Turns PGN text from any site into games: the main line is replayed and checked,
 * clock comments (`[%clk 0:02:58.7]`) are kept, and variations are ignored.
 */

export class GameImportError extends Error {
  override name = 'GameImportError'
}

/** Splits a file of several games at each new header section. */
export function splitPgn(text: string): string[] {
  const normalised = text.replace(/\r\n?/g, '\n').replace(/^﻿/, '')
  return normalised
    .split(/\n\s*\n(?=\s*\[\w+\s+")/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}

/** "0:02:58.7" or "2:58" → milliseconds. */
export function parseClock(value: string | undefined): number | null {
  if (!value) return null
  const parts = value.trim().split(':').map(Number)
  if (parts.length === 0 || parts.length > 3 || parts.some((part) => !Number.isFinite(part))) return null
  const seconds = parts.reduce((total, part) => total * 60 + part, 0)
  return Math.round(seconds * 1000)
}

/**
 * A speed from a PGN TimeControl ("180+2", "1/259200", "-"), using Lichess's estimate of
 * a game's length: the base time plus forty increments.
 */
export function timeClassOf(timeControl: string | undefined): TimeClass {
  if (!timeControl || timeControl === '-' || timeControl === '?') return 'unknown'
  if (timeControl.includes('/')) return 'daily'
  const [base, increment = '0'] = timeControl.split('+')
  const seconds = Number(base) + 40 * Number(increment)
  if (!Number.isFinite(seconds)) return 'unknown'
  if (seconds < 180) return 'bullet'
  if (seconds < 480) return 'blitz'
  if (seconds < 1500) return 'rapid'
  return 'classical'
}

/** When the game was played, from UTC headers when present; 0 when the PGN does not say. */
export function playedAtOf(headers: Readonly<Record<string, string>>): number {
  const date = (headers['UTCDate'] ?? headers['Date'] ?? '').replaceAll('.', '-')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 0
  const time = /^\d{2}:\d{2}:\d{2}$/.test(headers['UTCTime'] ?? '') ? headers['UTCTime'] : '00:00:00'
  const ms = Date.parse(`${date}T${time}Z`)
  return Number.isFinite(ms) ? ms : 0
}

/** A short, stable fingerprint for games that carry no id of their own. */
export function fingerprint(text: string): string {
  // cyrb53: two independent 32-bit hashes, enough to keep a personal archive free of clashes.
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ code, 2_654_435_761)
    h2 = Math.imul(h2 ^ code, 1_597_334_677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2_246_822_507) ^ Math.imul(h2 ^ (h2 >>> 13), 3_266_489_909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2_246_822_507) ^ Math.imul(h1 ^ (h1 >>> 13), 3_266_489_909)
  return (4_294_967_296 * (2_097_151 & h2) + (h1 >>> 0)).toString(36)
}

const rating = (value: string | undefined): number | null => {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

const isResult = (value: string | undefined): value is Result =>
  (RESULTS as readonly (string | undefined)[]).includes(value)

/** The side whose name is one of the owner's, if exactly one matches. */
export function ownerColor(white: string, black: string, ownerNames: readonly string[]): Color | null {
  const names = new Set(ownerNames.map((name) => name.trim().toLowerCase()).filter(Boolean))
  const isWhite = names.has(white.toLowerCase())
  const isBlack = names.has(black.toLowerCase())
  if (isWhite === isBlack) return null
  return isWhite ? 'white' : 'black'
}

export interface PgnImportOptions {
  source: GameSource
  /** Overrides the fingerprint, e.g. with a site's own game id. */
  id?: string
  url?: string | null
  /** Names the owner plays under, to tell which side was theirs. */
  ownerNames: readonly string[]
  timeClass?: TimeClass
}

/** Replays one game's main line. Throws {@link GameImportError} on unreadable or illegal moves. */
export function gameFromPgn(pgn: string, options: PgnImportOptions): ImportedGame {
  let parsed
  try {
    parsed = parsePgn(pgn)
  } catch (error) {
    throw new GameImportError(`This PGN could not be read: ${(error as Error).message}`)
  }
  const { headers } = parsed
  const startFen = headers['SetUp'] === '1' && headers['FEN'] ? headers['FEN'] : INITIAL_FEN
  try {
    sideToMove(startFen)
  } catch {
    throw new GameImportError('The starting position (FEN) in this PGN is invalid.')
  }

  const moves: string[] = []
  const sans: string[] = []
  const clocks: (number | null)[] = []
  let fen = startFen
  for (let node: PgnNode | undefined = parsed.children[0]; node; node = node.children[0]) {
    const applied = applySan(fen, node.san)
    if (!applied) {
      const number = Math.floor(moves.length / 2) + 1
      throw new GameImportError(`Move ${number} (${node.san}) is not legal in this game.`)
    }
    moves.push(toUci(applied.uci))
    sans.push(applied.san)
    clocks.push(parseClock(node.commands['clk']))
    fen = applied.fen
  }

  const white = headers['White'] ?? '?'
  const black = headers['Black'] ?? '?'
  const result = headers['Result']
  return {
    id:
      options.id ??
      `pgn:${fingerprint(`${white}|${black}|${headers['Date'] ?? ''}|${startFen}|${moves.join(' ')}`)}`,
    source: options.source,
    url: options.url ?? headers['Link'] ?? (headers['Site']?.startsWith('http') ? headers['Site'] : null),
    white: { name: white, rating: rating(headers['WhiteElo']) },
    black: { name: black, rating: rating(headers['BlackElo']) },
    playerColor: ownerColor(white, black, options.ownerNames),
    result: isResult(result) ? result : '*',
    termination: headers['Termination'] ?? null,
    timeClass: options.timeClass ?? timeClassOf(headers['TimeControl']),
    timeControl: headers['TimeControl'] && headers['TimeControl'] !== '-' ? headers['TimeControl'] : null,
    playedAt: playedAtOf(headers),
    startFen,
    moves,
    sans,
    clocks,
  }
}

export interface PgnBatch {
  games: ImportedGame[]
  /** One message per game that could not be imported. */
  errors: string[]
}

/** Imports every game in a PGN file, collecting the ones that fail instead of stopping. */
export function gamesFromPgnText(text: string, ownerNames: readonly string[]): PgnBatch {
  const games: ImportedGame[] = []
  const errors: string[] = []
  splitPgn(text).forEach((pgn, index) => {
    try {
      const game = gameFromPgn(pgn, { source: 'pgn', ownerNames })
      if (game.moves.length === 0) errors.push(`Game ${index + 1} has no moves.`)
      else games.push(game)
    } catch (error) {
      errors.push(`Game ${index + 1}: ${(error as Error).message}`)
    }
  })
  return { games, errors }
}
