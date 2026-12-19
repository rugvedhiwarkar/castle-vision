/**
 * Scoring every legal move of a position with Stockfish, for exercises judged offline
 * (docs/plans/opening-principles-course.md, "Judging exercises").
 */
import { Chess } from 'chess.js'
import type { EngineLine, LocalEngine } from './stockfish.ts'

/** A line's score from the side to move: centipawns, or a large number for a mate. */
export const scoreOfLine = (line: EngineLine): number => {
  if (line.mate !== null) return line.mate > 0 ? 10_000 - line.mate : -10_000 - line.mate
  return line.cp ?? 0
}

/**
 * Every legal move's score from the mover's side: the position after each move searched on its
 * own, which is far quicker than one search showing every move (MultiPV) and as exact for this.
 */
export async function scoreAllMoves(
  engine: LocalEngine,
  fen: string,
  depth: number,
): Promise<Record<string, number>> {
  const scores: Record<string, number> = {}
  for (const move of new Chess(fen).moves({ verbose: true })) {
    const after = new Chess(fen)
    after.move(move)
    if (after.isCheckmate()) scores[move.lan] = 10_000 - 1
    else if (after.isDraw()) scores[move.lan] = 0
    else {
      // Each search needs the engine to itself.
      // oxlint-disable-next-line no-await-in-loop
      const [line] = await engine.analyse(after.fen(), { depth, multiPv: 1 })
      scores[move.lan] = line ? -scoreOfLine(line) : 0
    }
  }
  return scores
}
