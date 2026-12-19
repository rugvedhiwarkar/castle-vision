import { movesFor, readBoard, type PieceMove, type PieceType, type PlacedPiece } from '@/lib/chess/position'
import { COLORS, isSquare, opposite, squareShade, type Color, type Square } from '@/lib/chess/square'
import { MOVE_IN_TEXT } from './speech'

/**
 * What the coach's words point at on the board, so the board can show it while he talks:
 * a move he describes ("bishop takes f4", "my queen checks from h4", "7.Bxf4") becomes an
 * arrow, and a piece ("my knight on f6", "your e5 pawn", "your d-pawn") or square ("f7") he
 * names a tinted square. A move not possible yet, because something stands in the way, still
 * gets its arrow when only one piece could ever make it: "my queen check from h4" at the start
 * shows the queen's road. A check he describes also shows its line to the king. The coach
 * speaks in the first person, so "my" pieces are his side's and "your" pieces the player's.
 * Words that fit more than one piece ("my knight" with two knights on the board) point at
 * nothing: a wrong mark would teach the wrong thing. A described move whose piece cannot be
 * told still tints its square.
 */

export interface MentionArrow {
  from: Square
  to: Square
}

/** A described move, and whose piece makes it. */
export interface MentionMove extends MentionArrow {
  color: Color
}

export interface Mentions {
  /** Moves described: from the piece to where it goes. */
  arrows: readonly MentionMove[]
  /** Checks described: from where the checking piece stands, or will, to the king. */
  checks: readonly MentionArrow[]
  /** Squares named, or holding a piece named, to tint. */
  squares: readonly Square[]
}

export interface MentionBoard {
  /** The position on the board while the words are shown. */
  fen: string
  /** The player's colour: "your" pieces; the coach's are "my". */
  player: Color
  /** The position before the last move: a piece just captured may be the one the coach means. */
  previousFen?: string | null
}

const PIECE_NAMES: Readonly<Record<string, PieceType>> = {
  king: 'k',
  queen: 'q',
  rook: 'r',
  bishop: 'b',
  knight: 'n',
  pawn: 'p',
}

const SAN_PIECES: Readonly<Record<string, PieceType>> = { K: 'k', Q: 'q', R: 'r', B: 'b', N: 'n' }

const START = String.raw`(?<![\w'’-])`
const END = String.raw`(?![\w'’-])`
const OWNER = String.raw`(?<owner>my|your)`
/** A piece by name or a pawn by its file ("d-pawn"); not "knights" or "king's". */
const PIECE = String.raw`(?:(?<file>[a-h])-pawn|(?<piece>king|queen|rook|bishop|knight|pawn))${END}`
const SQUARE = String.raw`(?<square>[a-h][1-8])${END}`
const ADVERB = String.raw`(?:then|now|also|just|simply|can|could|will|would)\s+`
const MOVE_VERB = String.raw`(?:(?:goes|jumps|steps|retreats|drops|comes)\s+)?(?:back\s+)?(?:to|takes\s+on|takes\s+(?:\w+\s+){0,2}on|takes|captures|lands\s+on|(?<check>checks?(?:\s+you)?\s+from))`

/** The patterns, most specific first; a later one never reads words an earlier one has read. */
const DESCRIBED_MOVE = new RegExp(
  `${START}(?:${OWNER}\\s+)?${PIECE}\\s+(?:${ADVERB})*${MOVE_VERB}\\s+${SQUARE}`,
  'gi',
)
const PIECE_ON = new RegExp(`${START}(?:${OWNER}\\s+)?${PIECE}\\s+(?:still\\s+)?on\\s+${SQUARE}`, 'gi')
const SQUARE_PIECE = new RegExp(
  `${START}(?:${OWNER}|the)\\s+(?<square>[a-h][1-8])\\s+(?<piece>king|queen|rook|bishop|knight|pawn)s?${END}`,
  'gi',
)
const POSSESSIVE_ON = new RegExp(`${START}(?<owner>mine|yours)\\s+on\\s+${SQUARE}`, 'gi')
const OWNED_PIECE = new RegExp(`${START}${OWNER}\\s+(?:(?<shade>dark|light)-squared\\s+)?${PIECE}`, 'gi')
const BARE_SQUARE = new RegExp(`${START}${SQUARE}`, 'gi')

const SAN =
  /^(?:(?<piece>[KQRBN])(?<fromFile>[a-h])?(?<fromRank>[1-8])?x?|(?<pawnFile>[a-h])x)?(?<to>[a-h][1-8])(?:=[QRBN])?$/

/** Which side's pieces words can mean, narrowest first. */
interface PieceSpec {
  owners: readonly Color[]
  type: PieceType
  file?: string
  rank?: string
  shade?: 'dark' | 'light'
}

/**
 * Whether a piece of `type` could go from `from` to `to` on an empty board: the road it takes
 * once nothing stands in the way. Pawns are left out; where they go depends on the board.
 */
function reaches(type: PieceType, from: Square, to: Square): boolean {
  const files = Math.abs(from.charCodeAt(0) - to.charCodeAt(0))
  const ranks = Math.abs(from.charCodeAt(1) - to.charCodeAt(1))
  if (files + ranks === 0) return false
  const line = files === 0 || ranks === 0
  const diagonal = files === ranks
  switch (type) {
    case 'n':
      return files * ranks === 2
    case 'b':
      return diagonal
    case 'r':
      return line
    case 'q':
      return diagonal || line
    case 'k':
      return Math.max(files, ranks) === 1
    case 'p':
      return false
  }
}

/** The clause's speaker, for words that name no owner: "I play pawn to d6" is the coach's move. */
function ownersFromSubject(text: string, index: number, player: Color): readonly Color[] {
  const sentence =
    text
      .slice(0, index)
      .split(/[.!?]\s/)
      .at(-1) ?? ''
  const coach = Math.max(-1, ...[...sentence.matchAll(/\bI\b/g)].map((match) => match.index))
  const you = Math.max(-1, ...[...sentence.matchAll(/\byou\b/gi)].map((match) => match.index))
  if (coach === you) return COLORS
  return [coach > you ? opposite(player) : player]
}

function ownersOf(word: string | undefined, text: string, index: number, player: Color): readonly Color[] {
  switch (word?.toLowerCase()) {
    case 'my':
    case 'mine':
      return [opposite(player)]
    case 'your':
    case 'yours':
      return [player]
    default:
      return ownersFromSubject(text, index, player)
  }
}

const fits = (piece: PlacedPiece | PieceMove, spec: PieceSpec, square: Square): boolean =>
  (spec.file === undefined || square.charAt(0) === spec.file) &&
  (spec.rank === undefined || square.charAt(1) === spec.rank) &&
  (spec.shade === undefined || squareShade(square) === spec.shade) &&
  ('type' in piece ? piece.type === spec.type : piece.piece === spec.type)

/** The pieces words can mean: by name, or a pawn by its file ("d-pawn"), optionally by square colour. */
function specOf(groups: Record<string, string | undefined>, owners: readonly Color[]): PieceSpec {
  const file = groups['file']?.toLowerCase()
  const shade = groups['shade']?.toLowerCase()
  const spec: PieceSpec = {
    owners,
    type: file ? 'p' : (PIECE_NAMES[groups['piece']?.toLowerCase() ?? ''] ?? 'p'),
  }
  if (file) spec.file = file
  if (shade === 'dark' || shade === 'light') spec.shade = shade
  return spec
}

const unique = <T extends MentionArrow>(arrows: readonly T[]): T[] =>
  arrows.filter(
    (arrow, i) => arrows.findIndex((other) => other.from === arrow.from && other.to === arrow.to) === i,
  )

export function findMentions(text: string, { fen, player, previousFen = null }: MentionBoard): Mentions {
  const board = readBoard(fen)
  const before = previousFen ? readBoard(previousFen) : null
  const legal = new Map<Color, PieceMove[]>()
  const movesOf = (color: Color): PieceMove[] => {
    let moves = legal.get(color)
    if (!moves) {
      moves = movesFor(fen, color)
      legal.set(color, moves)
    }
    return moves
  }

  const arrows: MentionMove[] = []
  const checks: MentionArrow[] = []
  const squares: Square[] = []
  const read: [number, number][] = []

  /** Whether a piece that fits stands on `square`; `moved` ignores where the words say it came from. */
  const standing = (spec: PieceSpec, square: Square, moved = false): boolean => {
    const piece = board.pieceAt(square)
    const where: PieceSpec = moved ? { owners: spec.owners, type: spec.type } : spec
    return piece !== undefined && spec.owners.includes(piece.color) && fits(piece, where, square)
  }

  /** Whether the piece on `square` arrived with the last move. */
  const arrived = (square: Square): boolean => {
    const now = board.pieceAt(square)
    const then = before?.pieceAt(square)
    return now !== undefined && (then?.type !== now.type || then.color !== now.color)
  }

  /**
   * The piece that makes a described move, drawing its arrow when it has yet to move; null
   * when the words fit no single piece.
   */
  const mover = (spec: PieceSpec, to: Square): PlacedPiece | null => {
    // With no owner known, a piece standing there may be the one to be taken ("knight takes
    // c6"): it is the mover only if it has just arrived, or if no other piece can go there.
    const there = standing(spec, to, true) ? (board.pieceAt(to) ?? null) : null
    if (there && (spec.owners.length === 1 || arrived(to))) return there
    const legalFrom = new Set(
      spec.owners.flatMap((color) =>
        movesOf(color)
          .filter((candidate) => candidate.to === to && fits(candidate, spec, candidate.from))
          .map((candidate) => candidate.from),
      ),
    )
    // A move not possible yet: the one piece whose road leads there.
    const from =
      legalFrom.size > 0
        ? [...legalFrom]
        : board.pieces
            .filter(
              (piece) =>
                spec.owners.includes(piece.color) &&
                fits(piece, spec, piece.square) &&
                reaches(piece.type, piece.square, to),
            )
            .map((piece) => piece.square)
    const [only] = from
    const piece = only ? board.pieceAt(only) : undefined
    if (from.length !== 1 || !only || !piece) return there
    arrows.push({ from: only, to, color: piece.color })
    return piece
  }

  /** A described move; a check also draws the line from its square to the king. */
  const move = (spec: PieceSpec, to: Square, check: boolean) => {
    const piece = mover(spec, to)
    if (!piece || piece.square === to) squares.push(to)
    if (!check || !piece) return
    const king = board.pieces.find(({ type, color }) => type === 'k' && color !== piece.color)
    if (king && reaches(piece.type, to, king.square)) checks.push({ from: to, to: king.square })
  }

  /** A piece named without a square: only when exactly one fits, and none has just been taken. */
  const ownedPiece = (spec: PieceSpec) => {
    const matching = (reader: typeof board) =>
      reader.pieces.filter((piece) => spec.owners.includes(piece.color) && fits(piece, spec, piece.square))
    const now = matching(board)
    const [only] = now
    if (now.length === 1 && only && (!before || matching(before).length <= now.length))
      squares.push(only.square)
  }

  const each = (
    pattern: RegExp,
    handle: (groups: Record<string, string | undefined>, index: number) => void,
  ) => {
    for (const match of text.matchAll(pattern)) {
      const start = match.index
      const end = start + match[0].length
      if (read.some(([from, to]) => start < to && end > from)) continue
      read.push([start, end])
      handle(match.groups ?? {}, start)
    }
  }

  /** A square named on its own, or with a piece whether or not it stands there ("a queen on e2"). */
  const tint = (groups: Record<string, string | undefined>) => {
    const square = groups['square']?.toLowerCase() ?? ''
    if (isSquare(square)) squares.push(square)
  }

  // Notation first: "7.Bxf4", "...Bb4", "Nf3".
  for (const match of text.matchAll(MOVE_IN_TEXT)) {
    const [whole, number, san = '', check] = match
    const start = match.index
    read.push([start, start + whole.length])
    const parsed = SAN.exec(san)?.groups
    const to = parsed?.['to']
    if (!parsed || !to || !isSquare(to)) continue // castling
    const owners: readonly Color[] = number
      ? [number.includes('...') ? 'black' : 'white']
      : ownersFromSubject(text, start, player)
    const spec: PieceSpec = { owners, type: SAN_PIECES[parsed['piece'] ?? ''] ?? 'p' }
    const file = parsed['fromFile'] ?? parsed['pawnFile'] ?? (parsed['piece'] ? undefined : to.charAt(0))
    if (file) spec.file = file
    if (parsed['fromRank']) spec.rank = parsed['fromRank']
    move(spec, to, check !== undefined)
  }

  each(DESCRIBED_MOVE, (groups, index) => {
    const to = groups['square']?.toLowerCase() ?? ''
    const spec = specOf(groups, ownersOf(groups['owner'], text, index, player))
    if (isSquare(to)) move(spec, to, groups['check'] !== undefined)
  })
  each(PIECE_ON, tint)
  each(SQUARE_PIECE, tint)
  each(POSSESSIVE_ON, tint)
  each(OWNED_PIECE, (groups) => ownedPiece(specOf(groups, ownersOf(groups['owner'], text, 0, player))))
  each(BARE_SQUARE, tint)

  const moves = unique(arrows)
  const lines = unique(checks)
  const pointed = new Set([...moves, ...lines].flatMap((arrow) => [arrow.from, arrow.to]))
  return {
    arrows: moves,
    checks: lines,
    squares: [...new Set(squares)].filter((square) => !pointed.has(square)),
  }
}
