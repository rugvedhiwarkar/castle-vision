import { z } from 'zod'

/**
 * The coach's remarks on the current game, kept so they survive a reload. `judgedPly`
 * is how far he has looked, whether or not each move earned a remark, so no move is
 * analysed twice; a takeback trims both back to the moves still on the board.
 */

export const remarkSchema = z.object({
  ply: z.number().int().min(1),
  text: z.string().min(1),
  /** Written by rule from Stockfish's facts, or reworded by Claude from the same facts. */
  by: z.enum(['rules', 'claude']),
})

export type Remark = z.output<typeof remarkSchema>

export const remarksStateSchema = z
  .object({
    gameId: z.string().min(1),
    judgedPly: z.number().int().min(0),
    remarks: z.array(remarkSchema),
  })
  .nullable()

export type RemarksState = z.output<typeof remarksStateSchema>

/** The state for `gameId` with `plies` moves on the board: a fresh one for a new game. */
export function forGame(state: RemarksState, gameId: string, plies: number): NonNullable<RemarksState> {
  if (!state || state.gameId !== gameId) return { gameId, judgedPly: 0, remarks: [] }
  if (state.judgedPly <= plies && state.remarks.every((remark) => remark.ply <= plies)) return state
  return {
    gameId,
    judgedPly: Math.min(state.judgedPly, plies),
    remarks: state.remarks.filter((remark) => remark.ply <= plies),
  }
}

/** Records that `ply` has been judged, with its remark if it earned one. */
export function withJudgedMove(
  state: RemarksState,
  gameId: string,
  ply: number,
  remark: Remark | null,
): NonNullable<RemarksState> {
  const current = forGame(state, gameId, Number.POSITIVE_INFINITY)
  return {
    gameId,
    judgedPly: Math.max(current.judgedPly, ply),
    remarks: remark
      ? [...current.remarks.filter((existing) => existing.ply !== ply), remark].toSorted(
          (a, b) => a.ply - b.ply,
        )
      : current.remarks,
  }
}

/** Replaces a remark's text with Claude's rewording, if the remark is still there. */
export function withReworded(state: RemarksState, gameId: string, ply: number, text: string): RemarksState {
  if (!state || state.gameId !== gameId || !state.remarks.some((remark) => remark.ply === ply)) return state
  return {
    ...state,
    remarks: state.remarks.map((remark) => (remark.ply === ply ? { ply, text, by: 'claude' } : remark)),
  }
}
