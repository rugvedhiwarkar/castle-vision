import { Chess } from 'chess.js'
import {
  hangingPieces,
  PIECE_VALUES,
  readPlacement,
  type Board,
  type BoardPiece,
  type PieceKind,
} from '@/features/principles/board'
import { applyMove } from '@/lib/chess/position'
import { FILES, opposite, type Color, type Square } from '@/lib/chess/square'
import { parseUci, type UciMove } from '@/lib/chess/uci'

/**
 * What a middlegame move does, as plain facts read from the board (docs/plans/middlegame-course.md,
 * "Judging"). An exercise names the idea it is about; these facts say whether a move carries it
 * out, and Stockfish says whether the move is any good. The same facts sort real-game moments by
 * tactic in the data scripts. Attacks are geometric, as in the opening rules.
 */

export type IdeaTag =
  | 'mate'
  | 'check'
  | 'capture'
  /** Takes a piece that was undefended, or worth more than the piece taking it. */
  | 'wins-material'
  /** Leaves an enemy piece hanging that was not hanging before, or threatens mate in one. */
  | 'threat'
  | 'mate-threat'
  /** Before the move the opponent could win a piece or mate at once; after it, less so. */
  | 'removes-threat'
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'discovered'
  /** A rook comes to a file without pawns of its own side. */
  | 'open-file'
  /** A rook or queen comes to the enemy's second rank. */
  | 'seventh-rank'
  /** The moved piece newly attacks an isolated, doubled or backward pawn. */
  | 'weak-pawn'
  /** A knight or bishop lands, guarded by a pawn, where no enemy pawn can ever chase it. */
  | 'outpost'
  /** The side's least active piece moves and reaches more squares. */
  | 'worst-piece'
  /** A pawn in front of a boxed-in king steps forward and gives it a square. */
  | 'luft'
  /** Takes an enemy piece that was bearing on the squares around the mover's king. */
  | 'trades-attacker'

export interface IdeaFacts {
  tags: ReadonlySet<IdeaTag>
  piece: PieceKind
  color: Color
  /** The value of what was captured, in pawns. */
  captured: number
}

const fileOf = (square: Square): string => square[0] ?? ''
const rankOf = (square: Square): number => Number(square[1])
const fileIndex = (square: Square): number => FILES.indexOf(fileOf(square) as never)

const sameKind = (board: Board, color: Color, kind: PieceKind): BoardPiece[] =>
  board.pieces.filter((piece) => piece.color === color && piece.kind === kind)

const kingOf = (board: Board, color: Color): BoardPiece | undefined => sameKind(board, color, 'k')[0]

/** The same placement with the other side to move; only sound when the side to move is not in check. */
const passTurn = (fen: string): string => {
  const fields = fen.split(' ')
  fields[1] = fields[1] === 'w' ? 'b' : 'w'
  fields[3] = '-'
  return fields.join(' ')
}

/** Whether the side to move has a mate in one. */
export function hasMateInOne(fen: string): boolean {
  const chess = new Chess(fen)
  return chess.moves({ verbose: true }).some((move) => {
    chess.move(move)
    const mate = chess.isCheckmate()
    chess.undo()
    return mate
  })
}

const squaresBetween = (from: Square, to: Square): Square[] => {
  const df = Math.sign(fileIndex(to) - fileIndex(from))
  const dr = Math.sign(rankOf(to) - rankOf(from))
  const squares: Square[] = []
  let file = fileIndex(from) + df
  let rank = rankOf(from) + dr
  while (file !== fileIndex(to) || rank !== rankOf(to)) {
    squares.push(`${FILES[file]}${rank}` as Square)
    file += df
    rank += dr
  }
  return squares
}

/** The first piece beyond `target` on the line from `from` through it, if the line is straight. */
function pieceBehind(board: Board, from: Square, target: Square): BoardPiece | undefined {
  const df = fileIndex(target) - fileIndex(from)
  const dr = rankOf(target) - rankOf(from)
  if (df !== 0 && dr !== 0 && Math.abs(df) !== Math.abs(dr)) return undefined
  const stepFile = Math.sign(df)
  const stepRank = Math.sign(dr)
  let file = fileIndex(target) + stepFile
  let rank = rankOf(target) + stepRank
  while (file >= 0 && file < 8 && rank >= 1 && rank <= 8) {
    const piece = board.at(`${FILES[file]}${rank}` as Square)
    if (piece) return piece
    file += stepFile
    rank += stepRank
  }
  return undefined
}

const SLIDERS: ReadonlySet<PieceKind> = new Set(['b', 'r', 'q'])
/** The king counts as the most valuable thing on a line. */
const lineValue = (kind: PieceKind): number => (kind === 'k' ? 100 : PIECE_VALUES[kind])

/** The enemy pieces the piece on `square` attacks that it could really win or that must move. */
function forkTargets(board: Board, square: Square, piece: BoardPiece): BoardPiece[] {
  return board
    .reach(square)
    .flatMap((target) => {
      const victim = board.at(target)
      return victim && victim.color !== piece.color && victim.kind !== 'p' ? [victim] : []
    })
    .filter(
      (victim) =>
        victim.kind === 'k' ||
        PIECE_VALUES[victim.kind] > PIECE_VALUES[piece.kind] ||
        board.attackers(victim.square, victim.color).length === 0,
    )
}

function lineTactics(after: Board, to: Square, piece: BoardPiece, tags: Set<IdeaTag>): void {
  if (!SLIDERS.has(piece.kind)) return
  for (const target of after.reach(to)) {
    const front = after.at(target)
    if (!front || front.color === piece.color || front.kind === 'p') continue
    const behind = pieceBehind(after, to, target)
    if (!behind || behind.color === piece.color || behind.kind === 'p') continue
    if (lineValue(behind.kind) > lineValue(front.kind)) tags.add('pin')
    else if (lineValue(front.kind) > lineValue(behind.kind)) tags.add('skewer')
  }
}

/** Whether moving away from `from` uncovers an attack by another piece on something valuable. */
function uncovers(before: Board, after: Board, from: Square, to: Square, color: Color): boolean {
  const enemy = opposite(color)
  return after.pieces.some((slider) => {
    if (slider.color !== color || !SLIDERS.has(slider.kind) || slider.square === to) return false
    return after.reach(slider.square).some((target) => {
      const victim = after.at(target)
      if (!victim || victim.color !== enemy || victim.kind === 'p') return false
      if (before.reach(slider.square).includes(target)) return false
      const valuable =
        victim.kind === 'k' ||
        PIECE_VALUES[victim.kind] > PIECE_VALUES[slider.kind] ||
        after.attackers(target, enemy).length === 0
      return valuable && squaresBetween(slider.square, target).includes(from)
    })
  })
}

const pawnsOn = (board: Board, color: Color, file: string): BoardPiece[] =>
  sameKind(board, color, 'p').filter((pawn) => fileOf(pawn.square) === file)

const neighbourFiles = (square: Square): string[] =>
  [FILES[fileIndex(square) - 1], FILES[fileIndex(square) + 1]].flatMap((file) => (file ? [file] : []))

/** Isolated, doubled or backward: the pawns a plan can aim at. */
export function isWeakPawn(board: Board, pawn: BoardPiece): boolean {
  const { color, square } = pawn
  const neighbours = neighbourFiles(square).flatMap((file) => pawnsOn(board, color, file))
  if (neighbours.length === 0) return true
  if (pawnsOn(board, color, fileOf(square)).length > 1) return true
  const forward = color === 'white' ? 1 : -1
  const rank = rankOf(square)
  const supportable = neighbours.some((other) => (rankOf(other.square) - rank) * forward <= 0)
  if (supportable) return false
  const stop = `${fileOf(square)}${rank + forward}` as Square
  return board.attackers(stop, opposite(color)).some((attacker) => attacker.kind === 'p')
}

function isOutpost(after: Board, square: Square, color: Color): boolean {
  const relativeRank = color === 'white' ? rankOf(square) : 9 - rankOf(square)
  if (relativeRank < 4 || relativeRank > 6) return false
  const guarded = after.attackers(square, color).some((piece) => piece.kind === 'p')
  if (!guarded) return false
  const forward = color === 'white' ? 1 : -1
  // An enemy pawn on a neighbouring file, still ahead of the square, could chase the piece away.
  return !neighbourFiles(square)
    .flatMap((file) => pawnsOn(after, opposite(color), file))
    .some((pawn) => (rankOf(pawn.square) - rankOf(square)) * forward > 0)
}

/** Squares a piece can go to: what it attacks, minus its own side's pieces. */
const mobility = (board: Board, piece: BoardPiece): number =>
  board.reach(piece.square).filter((square) => board.at(square)?.color !== piece.color).length

const ACTIVE_KINDS: ReadonlySet<PieceKind> = new Set(['n', 'b', 'r', 'q'])

function isWorstPiece(before: Board, after: Board, mover: BoardPiece, to: Square): boolean {
  if (!ACTIVE_KINDS.has(mover.kind)) return false
  const own = before.pieces.filter((piece) => piece.color === mover.color && ACTIVE_KINDS.has(piece.kind))
  const least = Math.min(...own.map((piece) => mobility(before, piece)))
  const moved = after.at(to)
  return mobility(before, mover) === least && moved !== undefined && mobility(after, moved) > least + 1
}

/** The empty squares off the back rank, next to the king, that the enemy does not attack. */
const flightSquares = (board: Board, king: BoardPiece): Square[] =>
  board
    .reach(king.square)
    .filter(
      (square) =>
        rankOf(square) !== rankOf(king.square) &&
        !board.at(square) &&
        board.attackers(square, opposite(king.color)).length === 0,
    )

function givesLuft(before: Board, after: Board, mover: BoardPiece, to: Square): boolean {
  if (mover.kind !== 'p') return false
  const king = kingOf(before, mover.color)
  const back = mover.color === 'white' ? 1 : 8
  if (!king || rankOf(king.square) !== back) return false
  const shield = Math.abs(fileIndex(mover.square) - fileIndex(king.square)) <= 1
  const home = rankOf(mover.square) === (mover.color === 'white' ? 2 : 7)
  if (!shield || !home || fileOf(mover.square) !== fileOf(to)) return false
  const kingAfter = kingOf(after, mover.color)
  return (
    flightSquares(before, king).length === 0 &&
    kingAfter !== undefined &&
    flightSquares(after, kingAfter).length > 0
  )
}

function bearsOnKing(before: Board, attacker: BoardPiece, color: Color): boolean {
  const king = kingOf(before, color)
  if (!king) return false
  const zone = new Set([king.square, ...before.reach(king.square)])
  return before.reach(attacker.square).some((square) => zone.has(square))
}

/** What `color`, to move in `fen`, could lose at once if it did nothing. */
function dangers(fen: string, color: Color): { hanging: number; mate: boolean } {
  return {
    hanging: hangingPieces(readPlacement(fen), color).length,
    mate: !new Chess(fen).inCheck() && hasMateInOne(passTurn(fen)),
  }
}

/** The facts of `move`, played from `fen`; null if it is illegal. */
export function ideaFacts(fen: string, move: UciMove): IdeaFacts | null {
  const played = applyMove(fen, move)
  if (!played) return null
  const before = readPlacement(fen)
  const after = readPlacement(played.fen)
  const mover = before.at(move.from)
  const moved = after.at(move.to)
  if (!mover || !moved) return null
  const { color, kind } = mover
  const enemy = opposite(color)
  const tags = new Set<IdeaTag>()

  const victim = before.at(move.to)
  const enPassant = kind === 'p' && fileOf(move.from) !== fileOf(move.to) && !victim
  const captured = victim ? PIECE_VALUES[victim.kind] : enPassant ? 1 : 0
  if (captured > 0) tags.add('capture')
  if (
    victim &&
    (before.attackers(move.to, enemy).length === 0 || PIECE_VALUES[victim.kind] > PIECE_VALUES[kind])
  )
    tags.add('wins-material')
  if (played.isCheck) tags.add('check')
  if (played.isCheckmate) tags.add('mate')

  const hangingBefore = new Set(hangingPieces(before, enemy).map((piece) => piece.square))
  const newlyHanging = hangingPieces(after, enemy).some((piece) => !hangingBefore.has(piece.square))
  // What it threatens is the mover's next move: seen by giving the turn straight back.
  const threatensMate = !played.isCheck && hasMateInOne(passTurn(played.fen))
  if (threatensMate) tags.add('mate-threat')
  if (newlyHanging || threatensMate) tags.add('threat')

  const dangerBefore = dangers(fen, color)
  const hangingAfter = hangingPieces(after, color).length
  const mateAfter = hasMateInOne(played.fen)
  if ((dangerBefore.mate && !mateAfter) || (dangerBefore.hanging > 0 && hangingAfter < dangerBefore.hanging))
    tags.add('removes-threat')

  if (forkTargets(after, move.to, moved).length >= 2) tags.add('fork')
  lineTactics(after, move.to, moved, tags)
  if (uncovers(before, after, move.from, move.to, color)) tags.add('discovered')

  if (kind === 'r' && fileOf(move.from) !== fileOf(move.to) && !pawnsOn(after, color, fileOf(move.to)).length)
    tags.add('open-file')
  if ((kind === 'r' || kind === 'q') && rankOf(move.to) === (color === 'white' ? 7 : 2))
    tags.add('seventh-rank')
  const attacksWeakPawn = after.reach(move.to).some((square) => {
    const target = after.at(square)
    return (
      target?.kind === 'p' &&
      target.color === enemy &&
      isWeakPawn(after, target) &&
      !before.reach(move.from).includes(square)
    )
  })
  if (attacksWeakPawn) tags.add('weak-pawn')
  if ((kind === 'n' || kind === 'b') && isOutpost(after, move.to, color)) tags.add('outpost')
  if (isWorstPiece(before, after, mover, move.to)) tags.add('worst-piece')
  if (givesLuft(before, after, mover, move.to)) tags.add('luft')
  if (victim && victim.kind !== 'p' && bearsOnKing(before, victim, color)) tags.add('trades-attacker')

  return { tags, piece: kind, color, captured }
}

export const IDEA_IDS = [
  'forcing',
  'safe',
  'candidates',
  'calculate',
  'plan',
  'save',
  'stop-threat',
  'open-file',
  'seventh-rank',
  'weak-pawn',
  'outpost',
  'worst-piece',
  'luft',
  'trade-attacker',
] as const

export type IdeaId = (typeof IDEA_IDS)[number]

/** Each idea: the moves that carry it out, as any of these tags; empty means any sound move. */
const IDEA_TAGS: Readonly<Record<IdeaId, readonly IdeaTag[]>> = {
  forcing: ['mate', 'check', 'capture', 'threat'],
  safe: [],
  candidates: [],
  calculate: [],
  plan: [],
  save: [],
  'stop-threat': ['removes-threat'],
  'open-file': ['open-file'],
  'seventh-rank': ['seventh-rank'],
  'weak-pawn': ['weak-pawn'],
  outpost: ['outpost'],
  'worst-piece': ['worst-piece'],
  luft: ['luft'],
  'trade-attacker': ['trades-attacker'],
}

/** An idea any sound move carries out: only the engine's score decides. */
export const isOpenIdea = (idea: IdeaId): boolean => IDEA_TAGS[idea].length === 0

/** Whether a move with `tags` carries out `idea`. */
export const fitsIdea = (idea: IdeaId, tags: ReadonlySet<IdeaTag>): boolean => {
  const wanted = IDEA_TAGS[idea]
  return wanted.length === 0 || wanted.some((tag) => tags.has(tag))
}

/** Whether the move `uci` carries out `idea` from `fen`. */
export function moveFitsIdea(fen: string, uci: string, idea: IdeaId): boolean {
  const facts = ideaFacts(fen, parseUci(uci))
  return facts !== null && fitsIdea(idea, facts.tags)
}
