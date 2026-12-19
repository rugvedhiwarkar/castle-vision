import { INITIAL_FEN, positionKey } from '@/lib/chess/position'

/** A move with the position it was played from, enough to number it. */
export interface NumberedMove {
  san: string
  fenBefore: string
}

/**
 * Formats moves as numbered movetext ("5...Bc5 6.d4 Bb4"). Numbers come from each
 * position's FEN, so lines starting mid-game or from a set-up position number correctly.
 */
export function formatMoves(moves: readonly NumberedMove[]): string {
  return moves
    .map((move, i) => {
      const [, turn, , , , fullmove] = move.fenBefore.split(' ')
      const number = fullmove ?? '1'
      if (turn === 'w') return `${number}.${move.san}`
      return i === 0 ? `${number}...${move.san}` : move.san
    })
    .join(' ')
}

/**
 * The moves played so far, or what the board shows before any: the starting position, or a
 * lesson's own set-up position.
 */
export const movesLabel = (moves: readonly NumberedMove[], startFen: string): string =>
  formatMoves(moves) ||
  (positionKey(startFen) === positionKey(INITIAL_FEN) ? 'Starting position' : 'The lesson’s position')
