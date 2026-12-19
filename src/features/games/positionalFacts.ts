import { legalMoveCount, readBoard, type BoardReader } from '@/lib/chess/position'
import { opposite, type Color, type Square } from '@/lib/chess/square'
import { materialBalance, pawnWeaknesses } from './whyItMatters'

/**
 * Measurable features of a position for one side, the ground truth an AI explanation of a
 * positional mistake may use: how freely the pieces move, development, the king's shelter,
 * the centre, rooks on open files and pawn weaknesses. Each is counted from the board, never
 * judged.
 */
export interface SideFacts {
  /** Legal moves the side would have if it were to move. */
  mobility: number | null
  /** Knights and bishops still on their starting squares. */
  undevelopedPieces: number
  king: 'castled' | 'not castled, can still castle' | 'moved without castling'
  /** Own pawns on the three files around the king, one or two ranks in front of it. */
  pawnsShieldingKing: number
  /** Attacks on d4, e4, d5 and e5, counted per attacking piece. */
  centreControl: number
  rooksOnOpenFiles: number
  rooksOnHalfOpenFiles: number
  doubledPawnFiles: string[]
  isolatedPawnFiles: string[]
}

export interface PositionFacts {
  /** White's material minus Black's, in pawns. */
  material: number
  white: SideFacts
  black: SideFacts
}

const HOME_MINORS: Record<Color, readonly Square[]> = {
  white: ['b1', 'g1', 'c1', 'f1'],
  black: ['b8', 'g8', 'c8', 'f8'],
}
const CENTRE: readonly Square[] = ['d4', 'e4', 'd5', 'e5']
const FILES = 'abcdefgh'

/** The same position with `color` to move (no en passant), to count its options. */
function mobilityOf(fen: string, color: Color): number | null {
  const fields = fen.split(' ')
  fields[1] = color === 'white' ? 'w' : 'b'
  fields[3] = '-'
  try {
    return legalMoveCount(fields.join(' '))
  } catch {
    // The other king would be in check: not a real position, so no count.
    return null
  }
}

function kingFacts(board: BoardReader, fen: string, color: Color) {
  const king = board.pieces.find((piece) => piece.type === 'k' && piece.color === color)
  const home = color === 'white' ? '1' : '8'
  const rights = fen.split(' ')[2] ?? '-'
  const canCastle = color === 'white' ? /[KQ]/.test(rights) : /[kq]/.test(rights)
  const castled =
    king?.square[1] === home && (king.square[0] === 'g' || king.square[0] === 'c' || king.square[0] === 'b')
  const status: SideFacts['king'] = castled
    ? 'castled'
    : canCastle
      ? 'not castled, can still castle'
      : 'moved without castling'
  if (!king) return { status, shield: 0 }
  const file = FILES.indexOf(king.square[0] ?? 'e')
  const rank = Number(king.square[1])
  const ahead = color === 'white' ? [rank + 1, rank + 2] : [rank - 1, rank - 2]
  const shield = board.pieces.filter(
    (piece) =>
      piece.type === 'p' &&
      piece.color === color &&
      Math.abs(FILES.indexOf(piece.square[0] ?? '') - file) <= 1 &&
      ahead.includes(Number(piece.square[1])),
  ).length
  return { status, shield }
}

function sideFacts(board: BoardReader, fen: string, color: Color): SideFacts {
  const pawnsOnFile = (file: string, side: Color) =>
    board.pieces.some((piece) => piece.type === 'p' && piece.color === side && piece.square[0] === file)
  const rooks = board.pieces.filter((piece) => piece.type === 'r' && piece.color === color)
  const king = kingFacts(board, fen, color)
  const weak = pawnWeaknesses(fen, color)
  return {
    mobility: mobilityOf(fen, color),
    undevelopedPieces: HOME_MINORS[color].filter((square) => {
      const piece = board.pieceAt(square)
      return piece?.color === color && (piece.type === 'n' || piece.type === 'b')
    }).length,
    king: king.status,
    pawnsShieldingKing: king.shield,
    centreControl: CENTRE.reduce((sum, square) => sum + board.attackers(square, color).length, 0),
    rooksOnOpenFiles: rooks.filter(
      (rook) =>
        !pawnsOnFile(rook.square[0] ?? '', color) && !pawnsOnFile(rook.square[0] ?? '', opposite(color)),
    ).length,
    rooksOnHalfOpenFiles: rooks.filter(
      (rook) =>
        !pawnsOnFile(rook.square[0] ?? '', color) && pawnsOnFile(rook.square[0] ?? '', opposite(color)),
    ).length,
    doubledPawnFiles: weak.doubled,
    isolatedPawnFiles: weak.isolated,
  }
}

export function positionFacts(fen: string): PositionFacts {
  const board = readBoard(fen)
  return {
    material: materialBalance(fen),
    white: sideFacts(board, fen, 'white'),
    black: sideFacts(board, fen, 'black'),
  }
}
