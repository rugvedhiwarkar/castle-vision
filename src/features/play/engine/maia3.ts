import { Chess } from 'chess.js'

/**
 * Input and output encoding for Maia-3 (CSSLab's human-move prediction network).
 *
 * The network always sees the board from the side to move: when Black is to move the
 * position is mirrored (ranks flipped, colours swapped), so moves are predicted for
 * "White" and mirrored back afterwards. Inputs are a 64 × 12 one-hot piece grid plus
 * the ratings of both players; outputs are logits over a fixed 4,352-move vocabulary
 * and loss/draw/win logits for the side to move.
 */

/** Squares × piece channels. */
export const BOARD_SHAPE = [64, 12] as const
export const MOVE_VOCABULARY_SIZE = 4352

/** Channel order: white P N B R Q K, then black p n b r q k. */
const PIECE_CHANNELS: Readonly<Record<string, number>> = {
  P: 0,
  N: 1,
  B: 2,
  R: 3,
  Q: 4,
  K: 5,
  p: 6,
  n: 7,
  b: 8,
  r: 9,
  q: 10,
  k: 11,
}

const FILES = 'abcdefgh'
const PROMOTION_ORDER = 'qrbn'
/** Every from→to square pair (64 × 64), followed by the 7th→8th-rank promotions. */
const PROMOTION_OFFSET = 64 * 64

const squareIndex = (square: string): number =>
  FILES.indexOf(square.charAt(0)) + 8 * (Number(square.charAt(1)) - 1)

const mirrorSquare = (square: string): string => `${square.charAt(0)}${9 - Number(square.charAt(1))}`

/** Mirrors a UCI move across the board's horizontal axis (e2e4 ↔ e7e5). */
export const mirrorUci = (uci: string): string =>
  `${mirrorSquare(uci.slice(0, 2))}${mirrorSquare(uci.slice(2, 4))}${uci.slice(4)}`

const swapCase = (text: string): string =>
  [...text].map((char) => (char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase())).join('')

/** The same position seen from the other side: ranks flipped, colours and rights swapped. */
export function mirrorFen(fen: string): string {
  const [placement = '', turn = 'w', castling = '-', enPassant = '-', halfmove = '0', fullmove = '1'] =
    fen.split(' ')
  const ranks = placement.split('/').toReversed().map(swapCase).join('/')
  const rights =
    castling === '-'
      ? '-'
      : ['K', 'Q', 'k', 'q'].filter((right) => swapCase(castling).includes(right)).join('') || '-'
  const target = enPassant === '-' ? '-' : mirrorSquare(enPassant)
  return [ranks, turn === 'w' ? 'b' : 'w', rights, target, halfmove, fullmove].join(' ')
}

/** Position of a (White-to-move) UCI move in the network's move vocabulary. */
export function moveIndex(uci: string): number {
  const from = squareIndex(uci.slice(0, 2))
  const to = squareIndex(uci.slice(2, 4))
  const promotion = uci.charAt(4)
  if (promotion === '') return from * 64 + to
  const fromFile = FILES.indexOf(uci.charAt(0))
  const toFile = FILES.indexOf(uci.charAt(2))
  return PROMOTION_OFFSET + (fromFile * 8 + toFile) * 4 + PROMOTION_ORDER.indexOf(promotion)
}

/** One-hot piece grid, square-major (a1, b1, …, h8), for a White-to-move placement. */
export function encodeBoard(placement: string): Float32Array {
  const tokens = new Float32Array(BOARD_SHAPE[0] * BOARD_SHAPE[1])
  placement.split('/').forEach((rank, rowFromTop) => {
    const rankIndex = 7 - rowFromTop
    let file = 0
    for (const char of rank) {
      const channel = PIECE_CHANNELS[char]
      if (channel === undefined) {
        file += Number(char)
      } else {
        tokens[(rankIndex * 8 + file) * BOARD_SHAPE[1] + channel] = 1
        file += 1
      }
    }
  })
  return tokens
}

export interface LegalMove {
  /** The move on the real board. */
  uci: string
  /** Its slot in the policy output. */
  index: number
}

export interface EncodedPosition {
  tokens: Float32Array
  legalMoves: LegalMove[]
}

/** Network input for a position, with the legal moves needed to read its policy. */
export function encodePosition(fen: string): EncodedPosition {
  const mirrored = fen.split(' ')[1] === 'b'
  const view = mirrored ? mirrorFen(fen) : fen
  const legalMoves = new Chess(view).moves({ verbose: true }).map((move): LegalMove => {
    const uci = `${move.from}${move.to}${move.promotion ?? ''}`
    return { uci: mirrored ? mirrorUci(uci) : uci, index: moveIndex(uci) }
  })
  return { tokens: encodeBoard(view.split(' ')[0] ?? ''), legalMoves }
}

export interface MoveProbability {
  uci: string
  probability: number
}

/** Softmax over the legal moves only, most likely first. */
export function decodePolicy(logits: ArrayLike<number>, legalMoves: readonly LegalMove[]): MoveProbability[] {
  if (legalMoves.length === 0) return []
  const values = legalMoves.map(({ index }) => logits[index] ?? Number.NEGATIVE_INFINITY)
  const max = Math.max(...values)
  const weights = values.map((value) => Math.exp(value - max))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  return legalMoves
    .map(({ uci }, i) => ({ uci, probability: (weights[i] ?? 0) / total }))
    .toSorted((a, b) => b.probability - a.probability)
}

/** Expected score (win = 1, draw = ½) for the side to move, from loss/draw/win logits. */
export function expectedScore(valueLogits: ArrayLike<number>): number {
  const [loss = 0, draw = 0, win = 0] = [valueLogits[0], valueLogits[1], valueLogits[2]]
  const max = Math.max(loss, draw, win)
  const [l, d, w] = [loss, draw, win].map((value) => Math.exp(value - max)) as [number, number, number]
  return (w + d / 2) / (l + d + w)
}
