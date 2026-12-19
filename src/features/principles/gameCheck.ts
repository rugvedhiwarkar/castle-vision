import type { Score } from '@/features/analysis/engine/uci'
import { applyMove, INITIAL_FEN, isInCheck, positionKey } from '@/lib/chess/position'
import type { Color, Square } from '@/lib/chess/square'
import { parseUci } from '@/lib/chess/uci'
import { hasCastled, moveFacts } from './rules'
import { minorsAtHome, readPlacement } from './board'
import type { PrincipleId } from './catalogue'
import { scoreFor } from './engineEval'
import { TOLERANCE_CP } from './judge'

/**
 * The principles check on a game (docs/plans/opening-principles-course.md, "Principles check on
 * games"): the opening rules a player broke in their first twelve moves, each tied to the lesson
 * that teaches it. It reads the same move facts as the exercises and the play-out. Where the game
 * has been analysed, a rule break the engine finds harmless is left out, so a good early queen
 * move or a sound f-pawn push is not condemned; an f-pawn move is only ever reported on the
 * engine's word, since the course itself teaches gambits with it.
 */

export const CHECK_MOVES = 12
/** Knights and bishops should all be out by then. */
export const DEVELOP_BY_MOVE = 10
/** Edge-pawn moves that count as too many. */
export const EDGE_PAWNS = 3

export type SlipKind =
  | 'early-queen'
  | 'same-piece-twice'
  | 'f-pawn'
  | 'edge-pawns'
  | 'loose-piece'
  | 'king-walk'
  | 'undeveloped'
  | 'uncastled'

export interface OpeningSlip {
  kind: SlipKind
  principle: PrincipleId
  /** The player's move number (1 for their first move). */
  moveNumber: number
  /** The move that broke the rule; null for what was missing by a move ("still at home by move 10"). */
  san: string | null
  /** The pieces concerned: the minors still at home, or the piece that was lost. */
  squares: readonly Square[]
}

const PRINCIPLE: Readonly<Record<SlipKind, PrincipleId>> = {
  'early-queen': 'queen-home',
  'same-piece-twice': 'one-move-per-piece',
  'f-pawn': 'f-pawn',
  'edge-pawns': 'few-pawns',
  'loose-piece': 'loose',
  'king-walk': 'castle',
  undeveloped: 'develop',
  uncastled: 'castle',
}

export interface GameCheckInput {
  startFen: string
  /** The game's moves in UCI. */
  moves: readonly string[]
  sans: readonly string[]
  color: Color
  /** Stockfish's score of each position, the start first, White's point of view; absent if not analysed. */
  scores?: readonly (Score | null)[] | null
}

/** Pawns on the d- and e-files at most, for the centre to count as open. */
const OPEN_CENTRE_PAWNS = 2

/** Whether trades have opened the centre for an uncastled king: half its four d- and e-pawns are gone. */
const centreOpen = (fen: string): boolean =>
  readPlacement(fen).pieces.filter(
    (piece) => piece.kind === 'p' && (piece.square[0] === 'd' || piece.square[0] === 'e'),
  ).length <= OPEN_CENTRE_PAWNS

/** The rules `color` broke in the game's first twelve moves, in the order they happened. */
export function openingSlips({ startFen, moves, sans, color, scores }: GameCheckInput): OpeningSlip[] {
  if (positionKey(startFen) !== positionKey(INITIAL_FEN)) return []
  const slips: OpeningSlip[] = []
  const seen = new Set<SlipKind>()
  const add = (slip: Omit<OpeningSlip, 'principle'>) => {
    if (seen.has(slip.kind)) return
    seen.add(slip.kind)
    slips.push({ ...slip, principle: PRINCIPLE[slip.kind] })
  }
  /** Whether the engine finds the move costly: null when the game has not been analysed there. */
  const costly = (ply: number): boolean | null => {
    const before = scores?.[ply]
    const after = scores?.[ply + 1]
    if (!before || !after) return null
    return scoreFor(before, color) - scoreFor(after, color) > TOLERANCE_CP
  }

  let fen = startFen
  let moveNumber = 0
  let edgePawns = 0
  for (const [ply, uci] of moves.entries()) {
    const played = applyMove(fen, parseUci(uci))
    if (!played) break
    const mine = ply % 2 === (color === 'white' ? 0 : 1)
    if (mine) {
      moveNumber += 1
      if (moveNumber > CHECK_MOVES) break
      const facts = moveFacts(fen, played.fen, parseUci(uci))
      const san = sans[ply] ?? uci
      const cost = costly(ply)
      if (!isInCheck(fen) && cost !== false) {
        if (facts.tags.has('early-queen')) add({ kind: 'early-queen', moveNumber, san, squares: [] })
        if (facts.tags.has('same-piece-twice'))
          add({ kind: 'same-piece-twice', moveNumber, san, squares: [] })
        if (facts.tags.has('king-walk')) add({ kind: 'king-walk', moveNumber, san, squares: [] })
        if (facts.tags.has('f-pawn') && cost === true) add({ kind: 'f-pawn', moveNumber, san, squares: [] })
        const reply = moves[ply + 1]
        const lost = reply ? facts.loose.find((square) => reply.slice(2, 4) === square) : undefined
        if (lost) add({ kind: 'loose-piece', moveNumber, san, squares: [lost] })
      }
      if (facts.tags.has('edge-pawn')) {
        edgePawns += 1
        if (edgePawns === EDGE_PAWNS) add({ kind: 'edge-pawns', moveNumber, san, squares: [] })
      }
      if (moveNumber === DEVELOP_BY_MOVE) {
        const home = minorsAtHome(readPlacement(played.fen), color).map((piece) => piece.square)
        if (home.length > 0) add({ kind: 'undeveloped', moveNumber, san: null, squares: home })
      }
      if (
        moveNumber === CHECK_MOVES &&
        !hasCastled(readPlacement(played.fen), color) &&
        !seen.has('king-walk') &&
        centreOpen(played.fen)
      )
        add({ kind: 'uncastled', moveNumber, san: null, squares: [] })
    }
    fen = played.fen
  }
  return slips
}

const PIECE_NAMES: Readonly<Record<string, string>> = {
  n: 'knight',
  b: 'bishop',
  q: 'queen',
  r: 'rook',
  p: 'pawn',
}

/** "knight on b1 and bishop on f1", naming the pieces on `squares` in `fen`. */
function pieceList(squares: readonly Square[], fen: string): string {
  const board = readPlacement(fen)
  const names = squares.map(
    (square) => `${PIECE_NAMES[board.at(square)?.kind ?? ''] ?? 'piece'} on ${square}`,
  )
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

/** What the coach says about a slip. */
export function slipText(slip: OpeningSlip): string {
  switch (slip.kind) {
    case 'early-queen':
      return 'Your queen came out before your knights and bishops.'
    case 'same-piece-twice':
      return 'You moved the same piece again while others were still at home.'
    case 'f-pawn':
      return 'This f-pawn move weakened your king, and it cost you.'
    case 'edge-pawns':
      return 'Your third edge-pawn move: those moves bring out nothing.'
    case 'loose-piece':
      return `This left a piece undefended on ${slip.squares[0] ?? ''}, and it was taken.`
    case 'king-walk':
      return 'Your king moved and gave up castling.'
    case 'undeveloped':
      return `By move ${slip.moveNumber}, your ${pieceList(slip.squares, INITIAL_FEN)} ${slip.squares.length > 1 ? 'were' : 'was'} still at home.`
    case 'uncastled':
      return `By move ${slip.moveNumber} your king still hadn’t castled, with the centre open.`
  }
}
