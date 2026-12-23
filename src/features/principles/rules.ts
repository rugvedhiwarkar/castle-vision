import { applyMove } from '@/lib/chess/position'
import { opposite, type Color, type Square } from '@/lib/chess/square'
import type { UciMove } from '@/lib/chess/uci'
import {
  CENTRE,
  hangingPieces,
  isAtHome,
  isCentre,
  isHanging,
  isWideCentre,
  minorsAtHome,
  PIECE_VALUES,
  readPlacement,
  type Board,
  type PieceKind,
} from './board'

/**
 * The opening rules as facts about a move (docs/plans/opening-principles-course.md, "New app
 * features" 1): what a move does for the centre, development and the king, and which rule of
 * thumb it breaks. The facts are plain chess; whether breaking a rule was wrong in a given
 * position is for the engine to say (`judge.ts`), so a good early queen move is not condemned.
 * Everything is read from the positions before and after the move, without the game's history:
 * a piece away from its starting square has moved before.
 */

export type MoveTag =
  /** A knight or bishop leaves its starting square. */
  | 'develops'
  /**
   * A knight or bishop that, after the move, stands in the wider centre or aims at it: a knight
   * at one of the four centre squares, a bishop along a diagonal through the sixteen (so Bb5 and
   * Bg5 count, a knight on the rim does not).
   */
  | 'towards-centre'
  | 'castles'
  /** A pawn steps onto one of the four centre squares. */
  | 'centre-pawn'
  /** A knight, bishop, rook or queen moves a second time while a knight or bishop is still at home. */
  | 'same-piece-twice'
  /** The queen moves while two or more knights and bishops are still at home. */
  | 'early-queen'
  /** An a- or h-pawn moves (not a capture). */
  | 'edge-pawn'
  /** The f-pawn moves while the king is still in the middle or castled on that side. */
  | 'f-pawn'
  /** The king moves without castling, giving up the right to castle on at least one side. */
  | 'king-walk'
  /** After the move, one of the mover's pieces can be won (see `isHanging`). */
  | 'leaves-loose'
  | 'captures'
  /** The moved piece attacks the opponent's queen: development with tempo. */
  | 'attacks-queen'
  /** After the move the rooks see each other along the back rank, and before it they did not. */
  | 'connects-rooks'
  /** A pawn takes a pawn, or steps up to attack one: a pawn break, which opens lines. */
  | 'pawn-break'

export interface MoveFacts {
  tags: ReadonlySet<MoveTag>
  /** The piece that moved. */
  piece: PieceKind
  color: Color
  /** The value of what was captured, in pawns (0 for none). */
  captured: number
  /** Squares of the mover's pieces left hanging (with `leaves-loose`). */
  loose: readonly Square[]
}

/** How many of the four centre squares `square`'s piece attacks. */
export const centreAim = (board: Board, square: Square): number =>
  board.reach(square).filter((target) => isCentre(target)).length

const aimsAtCentre = (board: Board, square: Square, kind: PieceKind): boolean =>
  kind === 'n' ? centreAim(board, square) > 0 : board.reach(square).some((target) => isWideCentre(target))

const KINGSIDE: Readonly<Record<Color, readonly Square[]>> = {
  white: ['e1', 'f1', 'g1', 'h1'],
  black: ['e8', 'f8', 'g8', 'h8'],
}

/** Whether `color`'s king has castled (or walked to where castling puts it). */
export function hasCastled(board: Board, color: Color): boolean {
  const back = color === 'white' ? '1' : '8'
  return board.pieces.some(
    (piece) =>
      piece.kind === 'k' &&
      piece.color === color &&
      ['b', 'c', 'g', 'h'].includes(piece.square[0] ?? '') &&
      piece.square[1] === back,
  )
}

const isCastling = (piece: PieceKind, move: UciMove): boolean =>
  piece === 'k' && Math.abs(move.from.charCodeAt(0) - move.to.charCodeAt(0)) === 2

/**
 * The facts of `move` from `fenBefore`, given `fenAfter` (the position it leads to). Callers
 * that have already played the move pass both; {@link classifyMove} plays it for them.
 */
export function moveFacts(fenBefore: string, fenAfter: string, move: UciMove): MoveFacts {
  const before = readPlacement(fenBefore)
  const after = readPlacement(fenAfter)
  const mover = before.at(move.from)
  if (!mover) throw new RangeError(`No piece on ${move.from} in ${fenBefore}`)
  const { kind, color } = mover
  const enemy = opposite(color)
  const tags = new Set<MoveTag>()

  const victim = before.at(move.to)
  // En passant takes a pawn that is not on the target square.
  const enPassant = kind === 'p' && move.from[0] !== move.to[0] && !victim
  const captured = victim ? PIECE_VALUES[victim.kind] : enPassant ? 1 : 0
  if (captured > 0) tags.add('captures')

  const minor = kind === 'n' || kind === 'b'
  if (minor && isAtHome(mover)) tags.add('develops')
  if (minor && (isWideCentre(move.to) || aimsAtCentre(after, move.to, kind))) tags.add('towards-centre')

  if (isCastling(kind, move)) tags.add('castles')
  else if (kind === 'k' && hasCastlingRight(fenBefore, color)) tags.add('king-walk')

  if (kind === 'p') {
    const file = move.from[0]
    if (isCentre(move.to)) tags.add('centre-pawn')
    if ((file === 'a' || file === 'h') && captured === 0) tags.add('edge-pawn')
    const king = before.pieces.find((piece) => piece.kind === 'k' && piece.color === color)
    if (file === 'f' && king && KINGSIDE[color].includes(king.square)) tags.add('f-pawn')
  }

  const homeMinors = minorsAtHome(before, color).length
  if (kind === 'q' && homeMinors >= 2) tags.add('early-queen')
  // Running from an attack is not the wasted move; the time was lost when the piece was chased.
  if (
    (minor || kind === 'r' || kind === 'q') &&
    !isAtHome(mover) &&
    captured === 0 &&
    homeMinors > 0 &&
    !isHanging(before, mover) &&
    !attackedByLesser(before, mover.square, kind, enemy)
  )
    tags.add('same-piece-twice')

  if (
    after.reach(move.to).some((square) => after.at(square)?.kind === 'q' && after.at(square)?.color === enemy)
  )
    tags.add('attacks-queen')

  if (rooksConnected(after, color) && !rooksConnected(before, color)) tags.add('connects-rooks')

  if (kind === 'p') {
    const tookPawn = victim?.kind === 'p' || enPassant
    const attacksPawn = after.reach(move.to).some((square) => {
      const target = after.at(square)
      return square[0] !== move.to[0] && target?.kind === 'p' && target.color === enemy
    })
    if (tookPawn || attacksPawn) tags.add('pawn-break')
  }

  // A capture that leaves the capturer en prise is a trade when it took at least as much.
  const loose = hangingPieces(after, color)
    .filter((piece) => !(piece.square === move.to && captured >= PIECE_VALUES[piece.kind]))
    .map((piece) => piece.square)
  if (loose.length > 0) tags.add('leaves-loose')

  return { tags, piece: kind, color, captured, loose }
}

/** {@link moveFacts} for a move not yet played; null if it is illegal in `fen`. */
export function classifyMove(fen: string, move: UciMove): MoveFacts | null {
  const played = applyMove(fen, move)
  return played ? moveFacts(fen, played.fen, move) : null
}

const attackedByLesser = (board: Board, square: Square, kind: PieceKind, by: Color): boolean =>
  board.attackers(square, by).some((attacker) => PIECE_VALUES[attacker.kind] < PIECE_VALUES[kind])

function hasCastlingRight(fen: string, color: Color): boolean {
  const rights = fen.split(' ')[2] ?? '-'
  return color === 'white' ? /[KQ]/.test(rights) : /[kq]/.test(rights)
}

/** How far a side has come in the opening, for the development counter beside the board. */
export interface Development {
  /** Knights and bishops off their starting squares, out of four. */
  minorsOut: number
  castled: boolean
  /** Whether both rooks see each other along the back rank: the opening's last job. */
  rooksConnected: boolean
  /** How many of the four centre squares the side's pawns and pieces attack. */
  centreSquares: number
}

/** Whether `color`'s two rooks stand on the back rank with nothing between them. */
function rooksConnected(board: Board, color: Color): boolean {
  const back = color === 'white' ? '1' : '8'
  const rooks = board.pieces.filter(
    (piece) => piece.kind === 'r' && piece.color === color && piece.square[1] === back,
  )
  const [first, second] = rooks
  return (
    rooks.length === 2 &&
    first !== undefined &&
    second !== undefined &&
    board.reach(first.square).includes(second.square)
  )
}

export function development(fen: string, color: Color): Development {
  const board = readPlacement(fen)
  return {
    minorsOut: 4 - minorsAtHome(board, color).length,
    castled: hasCastled(board, color),
    rooksConnected: rooksConnected(board, color),
    centreSquares: CENTRE.filter((square) => board.attackers(square, color).length > 0).length,
  }
}
