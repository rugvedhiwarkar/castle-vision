import { Chess } from 'chess.js'
import type { EngineLine, Score } from '@/features/analysis/engine'
import type { Wdl } from '@/lib/chess/syzygy/probe'
import type { TablebaseAnswer, TablebaseMove } from './tablebase'

/**
 * Stockfish standing in for the tablebase where no table answers: positions with more pieces
 * than Lichess's seven, or any position when offline (docs/plans/endgame-course.md, "Play-out
 * mode"). Its score becomes a result: a clear advantage counts as a win, anything smaller as a
 * draw, so a move "throws the result away" when it drops a winning score into equality.
 */

/** Centipawns from which a score counts as a win (two pawns, the course's "winning"). */
export const ENGINE_WIN_CP = 200

/** The result a score means for `side` (the score itself is from White's point of view). */
export function scoreToWdl(score: Score, side: 'white' | 'black'): Wdl {
  if (score.kind === 'mate') {
    if (score.moves === 0) return -2
    return score.winner === side ? 2 : -2
  }
  const value = side === 'white' ? score.value : -score.value
  if (value >= ENGINE_WIN_CP) return 2
  if (value <= -ENGINE_WIN_CP) return -2
  return 0
}

/**
 * A tablebase-shaped answer from Stockfish's lines for `fen`, one line per legal move
 * (MultiPV). Moves the search did not report have an unknown result. Distances are not
 * known, so they are 0 (dtz) and null (dtm).
 */
export function engineAnswer(fen: string, lines: readonly EngineLine[]): TablebaseAnswer {
  const chess = new Chess(fen)
  const side = chess.turn() === 'w' ? 'white' : 'black'
  const best = lines[0]
  const legal = chess.moves({ verbose: true })
  const moves = legal.map((move): TablebaseMove => {
    const line = lines.find((candidate) => candidate.pv[0] === move.lan)
    chess.move(move)
    const checkmate = chess.isCheckmate()
    const stalemate = chess.isStalemate()
    chess.undo()
    const wdl: Wdl | null = checkmate ? 2 : stalemate ? 0 : line ? scoreToWdl(line.score, side) : null
    return {
      uci: move.lan,
      san: move.san,
      wdl,
      dtz: wdl === null ? null : 0,
      dtm: checkmate ? 1 : null,
      zeroing: move.captured !== undefined || move.piece === 'p',
      checkmate,
      stalemate,
    }
  })
  const finished = legal.length === 0
  const wdl: Wdl = finished ? (chess.inCheck() ? -2 : 0) : best ? scoreToWdl(best.score, side) : 0
  return {
    source: 'engine',
    wdl,
    dtz: 0,
    dtm: null,
    checkmate: finished && chess.inCheck(),
    stalemate: finished && !chess.inCheck(),
    // The engine's best move first, so the defence and the "better was" arrow follow its choice.
    moves: moves.toSorted((a, b) => Number(b.uci === best?.pv[0]) - Number(a.uci === best?.pv[0])),
  }
}
