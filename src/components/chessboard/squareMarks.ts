import { isSquare, type Square } from '@/lib/chess/square'
import { DRAW_BRUSHES, type DrawBrush } from './drawColours'

/**
 * Right-click square highlights (as on Chess.com). chessground draws a right-clicked
 * square as a circle on its arrow layer, above the pieces; the board instead takes those
 * circles out and colours the square itself, underneath the piece.
 */

/** The drawing colours (see drawColours): plain right-click, Shift, Alt, Alt+Shift, Ctrl, Alt+Ctrl. */
export const MARK_BRUSHES = DRAW_BRUSHES
export type MarkBrush = DrawBrush

export type SquareMarks = ReadonlyMap<Square, MarkBrush>

const isMarkBrush = (brush: string | undefined): brush is MarkBrush =>
  (MARK_BRUSHES as readonly (string | undefined)[]).includes(brush)

interface DrawnShape {
  orig: string
  dest?: string | undefined
  brush?: string | undefined
}

/** Splits drawn shapes into circles (to become marks) and everything else (arrows). */
export function splitCircles<T extends DrawnShape>(shapes: readonly T[]): { circles: T[]; others: T[] } {
  const circles: T[] = []
  const others: T[] = []
  for (const shape of shapes) (shape.dest === undefined ? circles : others).push(shape)
  return { circles, others }
}

/**
 * Applies newly drawn circles: a square already marked in the same colour is cleared,
 * otherwise it takes the new colour.
 */
export function toggleMarks(marks: SquareMarks, circles: readonly DrawnShape[]): SquareMarks {
  const next = new Map(marks)
  for (const { orig, brush } of circles) {
    if (!isSquare(orig)) continue
    const colour = isMarkBrush(brush) ? brush : 'green'
    if (next.get(orig) === colour) next.delete(orig)
    else next.set(orig, colour)
  }
  return next
}

/** CSS class for a mark (styled in Chessboard.css). */
export const markClass = (brush: MarkBrush): string => `square--mark-${brush}`
