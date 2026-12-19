import type { BoardShape, SquareHighlight } from '@/components/chessboard/Chessboard'
import type { BoardAid } from '@/features/openings/course'
import type { Square } from '@/lib/chess/square'
import { CENTRE, hangingPieces, PIECE_VALUES, readPlacement, WIDE_CENTRE } from './board'

/**
 * The board drawings of the opening lessons (docs/plans/opening-principles-course.md, "Board
 * drawings"), chosen from what Viktor is saying: the centre lights up while he talks about the
 * centre, and loose pieces are circled with their attackers' arrows while he talks about loose
 * pieces. Pure, so the lesson page only draws what these return.
 */

/** Words that mean the wider sixteen-square centre rather than the four squares. */
const WIDE = /\b(sixteen|wider centre|big centre|bigger centre)\b/i
const CENTRE_WORD = /\bcentre\b/i
const DANGER_WORD = /\b(loose|undefended|unprotected|unguarded|hanging|hangs|en prise)\b/i

/** The centre squares to shade for `text`: the sixteen, the four, or none. */
export function centreShading(text: string): readonly Square[] {
  if (WIDE.test(text)) return WIDE_CENTRE
  return CENTRE_WORD.test(text) ? CENTRE : []
}

export interface DangerMark {
  /** The piece that can be won. */
  square: Square
  /** Its cheapest attacker, drawn as a red arrow. */
  attacker: Square
}

/** Pieces of either side that can be won in `fen`, while `text` talks about loose pieces. */
export function dangerMarks(fen: string, text: string): DangerMark[] {
  if (!DANGER_WORD.test(text)) return []
  const board = readPlacement(fen)
  return (['white', 'black'] as const).flatMap((color) =>
    hangingPieces(board, color).flatMap((piece) => {
      const [cheapest] = board
        .attackers(piece.square, color === 'white' ? 'black' : 'white')
        .toSorted((a, b) => PIECE_VALUES[a.kind] - PIECE_VALUES[b.kind])
      return cheapest ? [{ square: piece.square, attacker: cheapest.square }] : []
    }),
  )
}

/** A red ring for a loose piece, in the board's 100×100 square box. */
export const DANGER_RING =
  '<circle cx="50" cy="50" r="44" fill="none" stroke="rgb(220 60 50)" stroke-width="7" opacity="0.9"/>'

export interface LessonBoard {
  fen: string
  /** What the coach is saying now. */
  text: string
  /** The lesson's own highlights and drawings, which win over the aids. */
  highlights: ReadonlyMap<Square, SquareHighlight>
  shapes: readonly BoardShape[]
  /** Whether a question is waiting for the player's move: no danger marks then, they could give it away. */
  asking: boolean
}

/** The lesson board with the course's aids drawn in. */
export function lessonDrawings(
  aids: readonly BoardAid[],
  { fen, text, highlights, shapes, asking }: LessonBoard,
): { highlights: Map<Square, SquareHighlight>; shapes: BoardShape[] } {
  const shaded = new Map<Square, SquareHighlight>()
  if (aids.includes('centre')) for (const square of centreShading(text)) shaded.set(square, 'centre')
  for (const [square, variant] of highlights) shaded.set(square, variant)
  const drawn: BoardShape[] = [...shapes]
  if (aids.includes('danger') && !asking)
    for (const mark of dangerMarks(fen, text))
      drawn.push(
        { orig: mark.square, svg: DANGER_RING },
        { orig: mark.attacker, dest: mark.square, brush: 'red' },
      )
  return { highlights: shaded, shapes: drawn }
}
