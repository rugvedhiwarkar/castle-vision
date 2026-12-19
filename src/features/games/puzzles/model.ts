import { z } from 'zod'

/**
 * A puzzle made from one of the owner's own games, in the Lichess puzzle format the rest
 * of the app already plays: `fen` is the position before the opponent's move `moves[0]`,
 * and the remaining moves are the solution, starting with the owner's.
 */

export const OWN_PUZZLE_KINDS = ['mistake', 'missed-win'] as const
/** A move to find instead of a mistake you made, or a win you let slip after the opponent erred. */
export type OwnPuzzleKind = (typeof OWN_PUZZLE_KINDS)[number]

export const ownPuzzleSchema = z.object({
  id: z.string().min(1),
  gameId: z.string().min(1),
  /** Index in the game's moves of the move the owner actually played. */
  ply: z.number().int().min(0),
  kind: z.enum(OWN_PUZZLE_KINDS),
  fen: z.string().min(1),
  moves: z.array(z.string()).min(2),
  /** Estimated from the owner's rating in that game. */
  rating: z.number().int().positive(),
  themes: z.array(z.string()),
  /** What the owner played in the game, in UCI. */
  playedMove: z.string(),
  createdAt: z.number(),
})

export type OwnPuzzle = z.output<typeof ownPuzzleSchema>

/** Own-game puzzle ids carry this prefix, so they never clash with Lichess puzzle ids. */
export const OWN_PUZZLE_PREFIX = 'game:'

export const ownPuzzleId = (gameId: string, ply: number): string => `${OWN_PUZZLE_PREFIX}${gameId}:${ply}`

export const isOwnPuzzleId = (id: string): boolean => id.startsWith(OWN_PUZZLE_PREFIX)
