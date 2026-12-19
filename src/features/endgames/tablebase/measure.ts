import type { Measure } from '../positions'
import type { Tablebase } from './tablebase'

/**
 * What the side to move can achieve in a position, for choosing positions: its result, how
 * far a win is (to mate where known, else to the next capture or pawn move) and how many
 * moves keep that result. `pause` runs before each position; the app passes one that lets the
 * page repaint, since a search can measure hundreds of placements.
 */
export const tablebaseMeasure =
  (tablebase: Tablebase, pause?: () => Promise<void>): Measure =>
  async (fen) => {
    await pause?.()
    const answer = await tablebase.analyse(fen)
    return {
      wdl: answer.wdl,
      plies: answer.wdl === 2 ? Math.abs(answer.dtm ?? answer.dtz) : null,
      goodMoves: answer.moves.filter((move) => move.wdl === answer.wdl).length,
    }
  }
