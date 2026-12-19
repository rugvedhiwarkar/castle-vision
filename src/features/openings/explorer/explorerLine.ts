import { applyMove, INITIAL_FEN } from '@/lib/chess/position'
import { parseUci, toUci, type UciMove } from '@/lib/chess/uci'

/**
 * The explorer's line lives in the URL as comma-separated UCI moves from the start
 * (`?moves=e2e4,e7e5`), so positions can be bookmarked and the browser's Back works.
 */

export interface PlayedMove {
  uci: UciMove
  san: string
  fenBefore: string
  fenAfter: string
}

/** Replays the moves, stopping at the first unreadable or illegal one. */
export function replayLine(param: string | null): PlayedMove[] {
  const played: PlayedMove[] = []
  let fen = INITIAL_FEN
  for (const token of (param ?? '').split(',').filter(Boolean)) {
    let uci: UciMove
    try {
      uci = parseUci(token)
    } catch {
      break
    }
    const applied = applyMove(fen, uci)
    if (!applied) break
    played.push({ uci, san: applied.san, fenBefore: fen, fenAfter: applied.fen })
    fen = applied.fen
  }
  return played
}

export const lineParam = (moves: readonly { uci: UciMove }[]): string =>
  moves.map((move) => toUci(move.uci)).join(',')

/** The explorer URL for a line of moves from the start. */
export const explorerPath = (moves: readonly { uci: UciMove }[]): string =>
  moves.length > 0 ? `/openings/explorer?moves=${lineParam(moves)}` : '/openings/explorer'
