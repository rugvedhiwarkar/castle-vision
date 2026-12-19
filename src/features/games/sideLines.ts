import type { EngineAnalysis, Score } from '@/features/analysis/engine'
import { applyMove, sideToMove } from '@/lib/chess/position'
import { parseUci } from '@/lib/chess/uci'
import { classifyMove, type Classification } from './classification'
import { judge, whiteWinPercent } from './review'

/**
 * Free moves on the game review (docs/plans/community-and-coach.md, Part 1): from any position of
 * the game the player plays their own moves, a side line that leaves the game untouched. A line is
 * stored as UCI moves from the game position it branches from, one line per position.
 */

/** Longer lines stop taking moves: a side line is a "what if", not a second game. */
export const MAX_SIDE_MOVES = 40
/** Games whose side lines are kept, newest first. */
export const MAX_GAMES_WITH_LINES = 100

export const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/

export interface SideMove {
  uci: string
  san: string
  fenBefore: string
  /** The position after the move. */
  fen: string
}

/** The line's moves replayed from `fen`, stopping at the first that is not legal there. */
export function replayLine(fen: string, ucis: readonly string[]): SideMove[] {
  const moves: SideMove[] = []
  let position = fen
  for (const uci of ucis) {
    if (!UCI_MOVE.test(uci)) break
    const applied = applyMove(position, parseUci(uci))
    if (!applied) break
    moves.push({ uci, san: applied.san, fenBefore: position, fen: applied.fen })
    position = applied.fen
  }
  return moves
}

/**
 * Plays `uci` after the first `index` moves of a line. The line's own next move just steps along
 * it; any other move replaces what followed, as in an analysis board without branches. `index`
 * is how many of the line's moves are on the board afterwards.
 */
export function playInLine(
  ucis: readonly string[],
  index: number,
  uci: string,
): { ucis: string[]; index: number } {
  if (ucis[index] === uci) return { ucis: [...ucis], index: index + 1 }
  if (index >= MAX_SIDE_MOVES) return { ucis: [...ucis], index }
  return { ucis: [...ucis.slice(0, index), uci], index: index + 1 }
}

/** What Stockfish says about a position: its line, its score and its second choice. */
export interface PositionView {
  score: Score
  pv: readonly string[]
  second?: { move: string; score: Score } | null
}

/** A live analysis as a {@link PositionView}; null before its first line arrives. */
export function viewOf(analysis: EngineAnalysis | null): PositionView | null {
  const [first, second] = analysis?.lines ?? []
  if (!first) return null
  const secondMove = second?.pv[0]
  return {
    score: first.score,
    pv: first.pv,
    second: second && secondMove ? { move: secondMove, score: second.score } : null,
  }
}

export interface SideMoveVerdict {
  classification: Classification
  /** Stockfish's choice where it differs from the move tried. */
  best: { uci: string; san: string } | null
}

/**
 * A tried move's mark, by the same rules as the game's own moves: Stockfish's view of the
 * position before it and its score after. Never book (the line has left the game's opening) and
 * never a miss (only the game's errors are punishable).
 */
export function judgeSideMove(move: SideMove, before: PositionView, after: Score): SideMoveVerdict {
  const color = sideToMove(move.fenBefore)
  const moverWin = (score: Score) =>
    color === 'white' ? whiteWinPercent(score) : 100 - whiteWinPercent(score)
  const bestUci = before.pv[0]
  const engineMove = bestUci === move.uci
  const classification = classifyMove({
    color,
    uci: move.uci,
    san: move.san,
    fenBefore: move.fenBefore,
    fenAfter: move.fen,
    winBefore: moverWin(before.score),
    winAfter: moverWin(after),
    engine: { move: bestUci, score: before.score, second: before.second },
    judgement: engineMove || bestUci === undefined ? null : judge(before.score, after, color),
    inBook: false,
    previous: null,
  })
  const bestSan = bestUci && !engineMove ? applyMove(move.fenBefore, parseUci(bestUci))?.san : undefined
  return { classification, best: bestUci && bestSan ? { uci: bestUci, san: bestSan } : null }
}

/** One game's saved side lines, by the ply they branch from (as a string: a record key). */
export interface SavedGameLines {
  gameId: string
  lines: Record<string, string[]>
}

/** Every game's saved side lines, newest first. */
export type SavedSideLines = SavedGameLines[]

/** A game's side lines by the ply they branch from. */
export function linesOf(
  saved: readonly SavedGameLines[],
  gameId: string,
): ReadonlyMap<number, readonly string[]> {
  const entry = saved.find((candidate) => candidate.gameId === gameId)
  return new Map(Object.entries(entry?.lines ?? {}).map(([ply, ucis]) => [Number(ply), ucis]))
}

/** Saves (or, when `ucis` is empty, removes) the line from `ply`; the game moves to the front. */
export function withLine(
  saved: readonly SavedGameLines[],
  gameId: string,
  ply: number,
  ucis: readonly string[],
): SavedSideLines {
  const entry = saved.find((candidate) => candidate.gameId === gameId)
  const { [String(ply)]: _replaced, ...others } = entry?.lines ?? {}
  const lines = ucis.length > 0 ? { ...others, [String(ply)]: [...ucis] } : others
  const rest = saved.filter((candidate) => candidate.gameId !== gameId)
  return Object.keys(lines).length > 0 ? [{ gameId, lines }, ...rest].slice(0, MAX_GAMES_WITH_LINES) : rest
}

/** Forgets the side lines of deleted games. */
export const withoutGames = (
  saved: readonly SavedGameLines[],
  gameIds: ReadonlySet<string>,
): SavedSideLines => saved.filter((entry) => !gameIds.has(entry.gameId))
