import { SQUARES, type Square } from '@/lib/chess/square'

/**
 * The line recorded for a square (`npm run data:voice -- app/squares`). The capital keeps the voice
 * from reading "a4" as the word "a", and the full stop gives it a settled ending.
 */
export const squareLine = (square: Square): string => `${square.toUpperCase()}.`

export const SQUARE_LINES: readonly string[] = SQUARES.map(squareLine)
