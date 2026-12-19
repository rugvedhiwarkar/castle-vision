import { Chess } from 'chess.js'
import type { Color } from '@/lib/chess/square'
import { parseUci, type UciMove } from '@/lib/chess/uci'
import type { MaiaStyle } from './maiaPlay'
import { COACH } from '@/features/coach/persona'

/** Who the player faces. The coach plays Maia's moves and talks the player through the game. */
export const OPPONENTS = ['maia', 'coach'] as const
export type Opponent = (typeof OPPONENTS)[number]

/**
 * A game against Maia (or the coach, who plays with Maia's moves), stored as its UCI move list from the standard start position.
 * Everything else (positions, SAN, how it ended on the board) is derived by replaying.
 */

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export type Termination =
  | 'checkmate'
  | 'stalemate'
  | 'threefold-repetition'
  | 'insufficient-material'
  | 'fifty-move-rule'
  | 'resignation'
  | 'draw-agreement'

export const TERMINATIONS = [
  'checkmate',
  'stalemate',
  'threefold-repetition',
  'insufficient-material',
  'fifty-move-rule',
  'resignation',
  'draw-agreement',
] as const satisfies readonly Termination[]

export interface Outcome {
  /** `null` for a draw. */
  winner: Color | null
  termination: Termination
}

export type GameResult = '1-0' | '0-1' | '1/2-1/2'

export interface GameSettings {
  opponent: Opponent
  playerColor: Color
  maiaRating: number
  playerRating: number
  style: MaiaStyle
}

export interface Game extends GameSettings {
  id: string
  startedAt: number
  endedAt: number | null
  /** UCI moves from the start position. */
  moves: string[]
  takebacks: number
  /** Ply at which the player last offered a draw: one offer per position. */
  drawOfferedAt: number | null
  outcome: Outcome | null
}

export interface Timeline {
  /** Position after each ply; `fens[0]` is the start position. */
  fens: string[]
  sans: string[]
  moves: UciMove[]
  /** How the game ended on the board, if it has. */
  ending: Outcome | null
}

const other = (color: Color): Color => (color === 'white' ? 'black' : 'white')

export const colorToMove = (ply: number): Color => (ply % 2 === 0 ? 'white' : 'black')

export const maiaColor = (game: Pick<Game, 'playerColor'>): Color => other(game.playerColor)

export const isPlayersTurn = (game: Game): boolean =>
  game.outcome === null && colorToMove(game.moves.length) === game.playerColor

function boardEnding(chess: Chess): Outcome | null {
  if (chess.isCheckmate()) {
    return { winner: chess.turn() === 'w' ? 'black' : 'white', termination: 'checkmate' }
  }
  if (chess.isStalemate()) return { winner: null, termination: 'stalemate' }
  if (chess.isInsufficientMaterial()) return { winner: null, termination: 'insufficient-material' }
  if (chess.isThreefoldRepetition()) return { winner: null, termination: 'threefold-repetition' }
  if (chess.isDrawByFiftyMoves()) return { winner: null, termination: 'fifty-move-rule' }
  return null
}

function play(moves: readonly string[]): { chess: Chess; timeline: Timeline } {
  const chess = new Chess()
  const timeline: Timeline = { fens: [chess.fen()], sans: [], moves: [], ending: null }
  for (const uci of moves) {
    if (boardEnding(chess)) throw new RangeError(`Move after the game ended: ${uci}`)
    const move = parseUci(uci)
    const result = chess.move({ from: move.from, to: move.to, promotion: move.promotion })
    timeline.fens.push(chess.fen())
    timeline.sans.push(result.san)
    timeline.moves.push(move)
  }
  timeline.ending = boardEnding(chess)
  return { chess, timeline }
}

/** Replays a move list. Throws on an illegal move, or one played after the game ended. */
export const replay = (moves: readonly string[]): Timeline => play(moves).timeline

/** Whether `moves` is a legal game from the start position (used to validate stored games). */
export function isLegalLine(moves: readonly string[]): boolean {
  try {
    play(moves)
    return true
  } catch {
    return false
  }
}

export function createGame(settings: GameSettings, { id, now }: { id: string; now: number }): Game {
  return {
    ...settings,
    id,
    startedAt: now,
    endedAt: null,
    moves: [],
    takebacks: 0,
    drawOfferedAt: null,
    outcome: null,
  }
}

const finish = (game: Game, outcome: Outcome, now: number): Game => ({ ...game, outcome, endedAt: now })

/** Adds a move for whichever side is to move. Returns `null` if it is illegal or the game is over. */
export function playMove(game: Game, uci: string, now: number): Game | null {
  if (game.outcome) return null
  const moves = [...game.moves, uci]
  let timeline: Timeline
  try {
    timeline = replay(moves)
  } catch {
    return null
  }
  const next = { ...game, moves }
  return timeline.ending ? finish(next, timeline.ending, now) : next
}

/**
 * Plies a takeback removes: back to the player's previous turn, taking back their last
 * move and Maia's reply to it (or just their move while Maia is still thinking).
 */
export function takebackPlies(game: Game): number {
  if (game.outcome) return 0
  const plies = isPlayersTurn(game) ? 2 : 1
  return game.moves.length >= plies ? plies : 0
}

export function takeBack(game: Game): Game {
  const plies = takebackPlies(game)
  if (plies === 0) return game
  const moves = game.moves.slice(0, -plies)
  return {
    ...game,
    moves,
    takebacks: game.takebacks + 1,
    drawOfferedAt:
      game.drawOfferedAt !== null && game.drawOfferedAt <= moves.length ? game.drawOfferedAt : null,
  }
}

export const resign = (game: Game, now: number): Game =>
  game.outcome ? game : finish(game, { winner: maiaColor(game), termination: 'resignation' }, now)

export const canOfferDraw = (game: Game): boolean =>
  isPlayersTurn(game) && game.moves.length > 0 && game.drawOfferedAt !== game.moves.length

/** Records a declined offer, so the player cannot ask again until the position changes. */
export const declineDraw = (game: Game): Game => ({ ...game, drawOfferedAt: game.moves.length })

export const agreeDraw = (game: Game, now: number): Game =>
  game.outcome ? game : finish(game, { winner: null, termination: 'draw-agreement' }, now)

export function resultOf(outcome: Outcome | null): GameResult | '*' {
  if (!outcome) return '*'
  if (outcome.winner === null) return '1/2-1/2'
  return outcome.winner === 'white' ? '1-0' : '0-1'
}

/** The player's score: 1 for a win, ½ for a draw, 0 for a loss. */
export function playerScore(game: Game): number | null {
  if (!game.outcome) return null
  if (game.outcome.winner === null) return 0.5
  return game.outcome.winner === game.playerColor ? 1 : 0
}

export const maiaName = (rating: number): string => `Maia-3 ${rating}`

/** The opponent as the player sees them named. */
export const opponentName = (game: Pick<Game, 'opponent' | 'maiaRating'>): string =>
  game.opponent === 'coach' ? COACH.name : maiaName(game.maiaRating)

const TERMINATION_TEXT: Record<Termination, string> = {
  checkmate: 'Checkmate',
  stalemate: 'Stalemate',
  'threefold-repetition': 'Threefold repetition',
  'insufficient-material': 'Insufficient material',
  'fifty-move-rule': 'Fifty-move rule',
  resignation: 'Resignation',
  'draw-agreement': 'Draw by agreement',
}

export const describeTermination = (termination: Termination): string => TERMINATION_TEXT[termination]

const pad = (value: number) => String(value).padStart(2, '0')

const pgnDate = (epochMs: number): string => {
  const date = new Date(epochMs)
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`
}

/** The game as PGN, ready to paste into Lichess or any other analysis board. */
export function toPgn(game: Game): string {
  const { chess } = play(game.moves)
  const maia = opponentName(game)
  const white = game.playerColor === 'white'
  const result = resultOf(game.outcome)
  chess.setHeader('Event', 'Castle Vision practice')
  chess.setHeader('Site', 'Castle Vision')
  chess.setHeader('Date', pgnDate(game.startedAt))
  chess.setHeader('White', white ? 'You' : maia)
  chess.setHeader('Black', white ? maia : 'You')
  chess.setHeader('Result', result)
  chess.setHeader('WhiteElo', String(white ? game.playerRating : game.maiaRating))
  chess.setHeader('BlackElo', String(white ? game.maiaRating : game.playerRating))
  if (game.outcome) chess.setHeader('Termination', describeTermination(game.outcome.termination))
  return chess.pgn()
}
