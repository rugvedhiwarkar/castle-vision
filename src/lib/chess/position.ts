import { Chess } from 'chess.js'
import type { Color, Square } from './square'
import { parseUci, type UciMove } from './uci'

/**
 * Thin, immutable façade over chess.js. Positions are passed around as FEN strings so
 * domain state stays serialisable; a Chess instance never escapes this module.
 */

export interface AppliedMove {
  fen: string
  san: string
  isCheck: boolean
  isCheckmate: boolean
}

const load = (fen: string): Chess => new Chess(fen)

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/**
 * Identifies a position regardless of how it was reached: placement, side to move,
 * castling rights and en-passant square, without the move counters. Transpositions
 * therefore share a key.
 */
export const positionKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ')

export const sideToMove = (fen: string): Color => (load(fen).turn() === 'w' ? 'white' : 'black')

export const isInCheck = (fen: string): boolean => load(fen).inCheck()

/**
 * Why `fen` cannot be analysed, in words for the player; null for a position that can. chess.js
 * reads any legal placement of the pieces, but Stockfish may crash on one no game can reach: a
 * king that could be captured, or more pieces than a side starts with.
 */
export function positionProblem(fen: string): string | null {
  let chess: Chess
  try {
    chess = load(fen)
  } catch {
    return 'That is not a valid position (FEN).'
  }
  const pieces = chess.board().flat()
  for (const [side, name] of [
    ['w', 'White'],
    ['b', 'Black'],
  ] as const) {
    const own = pieces.filter((piece) => piece?.color === side)
    if (own.length > 16) return `${name} has more than 16 pieces, so no game can reach this position.`
    if (own.filter((piece) => piece?.type === 'p').length > 8)
      return `${name} has more than 8 pawns, so no game can reach this position.`
  }
  const turn = chess.turn()
  const waiting = turn === 'w' ? 'b' : 'w'
  const king = chess.findPiece({ type: 'k', color: waiting })[0]
  if (king && chess.isAttacked(king, turn))
    return turn === 'w'
      ? 'Black is in check, so it cannot be White’s move.'
      : 'White is in check, so it cannot be Black’s move.'
  return null
}

/** Applies a move; returns `null` when it is illegal in the given position. */
export function applyMove(fen: string, move: UciMove): AppliedMove | null {
  const chess = load(fen)
  try {
    const result = chess.move({ from: move.from, to: move.to, promotion: move.promotion })
    return { fen: chess.fen(), san: result.san, isCheck: chess.inCheck(), isCheckmate: chess.isCheckmate() }
  } catch {
    return null
  }
}

export interface AppliedSanMove extends AppliedMove {
  uci: UciMove
}

/** Applies a move written in SAN; returns `null` when it is illegal or unreadable. */
export function applySan(fen: string, san: string): AppliedSanMove | null {
  const chess = load(fen)
  try {
    const result = chess.move(san)
    return {
      fen: chess.fen(),
      san: result.san,
      uci: parseUci(result.lan),
      isCheck: chess.inCheck(),
      isCheckmate: chess.isCheckmate(),
    }
  } catch {
    return null
  }
}

/** Legal destinations per origin square, in the shape chessground expects. */
export function legalDestinations(fen: string): Map<Square, Square[]> {
  const destinations = new Map<Square, Square[]>()
  for (const move of load(fen).moves({ verbose: true })) {
    const from = move.from as Square
    const targets = destinations.get(from)
    if (targets) {
      if (!targets.includes(move.to as Square)) targets.push(move.to as Square)
    } else {
      destinations.set(from, [move.to as Square])
    }
  }
  return destinations
}

/** Whether moving `from` → `to` is a pawn promotion (and so needs a piece choice). */
export function isPromotion(fen: string, from: Square, to: Square): boolean {
  return load(fen)
    .moves({ square: from, verbose: true })
    .some((move) => move.to === to && move.promotion !== undefined)
}

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'

export interface PlacedPiece {
  square: Square
  type: PieceType
  color: Color
}

const toColor = (color: 'w' | 'b'): Color => (color === 'w' ? 'white' : 'black')
const fromColor = (color: Color): 'w' | 'b' => (color === 'white' ? 'w' : 'b')

/** Every piece on the board. */
export function piecesOf(fen: string): PlacedPiece[] {
  return load(fen)
    .board()
    .flat()
    .flatMap((piece) =>
      piece ? [{ square: piece.square as Square, type: piece.type, color: toColor(piece.color) }] : [],
    )
}

export interface PieceMove {
  from: Square
  to: Square
  piece: PieceType
}

/**
 * `color`'s legal moves as if it were their turn: what a side could do next, for talking
 * about threats and plans. The en-passant square belongs to the side to move, so it is dropped
 * when the turn changes hands. A promotion appears once per piece it can promote to.
 */
export function movesFor(fen: string, color: Color): PieceMove[] {
  const [placement = '', turn, castling = '-', , ...counters] = fen.split(' ')
  const side = fromColor(color)
  const asTheirTurn = turn === side ? fen : [placement, side, castling, '-', ...counters].join(' ')
  try {
    return load(asTheirTurn)
      .moves({ verbose: true })
      .map((move) => ({ from: move.from as Square, to: move.to as Square, piece: move.piece }))
  } catch {
    // chess.js rejects positions it cannot play from (a missing king, say): no moves to talk about.
    return []
  }
}

/** Squares of `by`'s pieces that attack `square` (whether or not a piece stands there). */
export const attackersOf = (fen: string, square: Square, by: Color): Square[] =>
  load(fen).attackers(square, fromColor(by)) as Square[]

export interface BoardReader {
  pieces: readonly PlacedPiece[]
  pieceAt(square: Square): PlacedPiece | undefined
  attackers(square: Square, by: Color): Square[]
}

/**
 * The pieces of `fen` and who attacks what, from one reading of the position: for code that
 * asks many questions about the same board (reading it once per question is slow).
 */
export function readBoard(fen: string): BoardReader {
  const chess = load(fen)
  const pieces = chess
    .board()
    .flat()
    .flatMap((piece) =>
      piece ? [{ square: piece.square as Square, type: piece.type, color: toColor(piece.color) }] : [],
    )
  const bySquare = new Map(pieces.map((piece) => [piece.square, piece]))
  return {
    pieces,
    pieceAt: (square) => bySquare.get(square),
    attackers: (square, by) => chess.attackers(square, fromColor(by)) as Square[],
  }
}

/**
 * The SAN of each move, each played from `fen` itself (not one after another); null for an
 * illegal one. Faster than {@link applyMove} when only the names are wanted.
 */
export function sansFrom(fen: string, moves: readonly UciMove[]): (string | null)[] {
  const chess = load(fen)
  return moves.map((move) => {
    try {
      const san = chess.move({ from: move.from, to: move.to, promotion: move.promotion }).san
      chess.undo()
      return san
    } catch {
      return null
    }
  })
}

/** How many legal moves the side to move has. */
export const legalMoveCount = (fen: string): number => load(fen).moves().length

/**
 * The position before each move and after the last, replayed on one board, stopping at the
 * first illegal move.
 */
export function replayPositions(startFen: string, moves: readonly UciMove[]): string[] {
  const chess = load(startFen)
  const fens = [startFen]
  for (const move of moves) {
    try {
      chess.move({ from: move.from, to: move.to, promotion: move.promotion })
    } catch {
      break
    }
    fens.push(chess.fen())
  }
  return fens
}

export const isCheckmate = (fen: string): boolean => load(fen).isCheckmate()
