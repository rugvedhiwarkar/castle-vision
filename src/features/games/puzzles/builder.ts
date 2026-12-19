import type { AnalyseOptions, EngineAnalysis, Score } from '@/features/analysis/engine'
import { applyMove, isCheckmate } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { parseUci } from '@/lib/chess/uci'
import { chancesFor, type PuzzleCandidate } from './candidates'
import { ownPuzzleId, type OwnPuzzle } from './model'
import { tagThemes } from './themes'

/**
 * Turns a candidate into a puzzle only when Stockfish agrees it has one clear answer, as
 * Lichess does for its own puzzles: at every turn of the player, the best move must be
 * clearly better than the second best. The line continues while that holds.
 */

/** Thinking time per position while checking a puzzle; a little longer than game analysis. */
export const PUZZLE_MOVETIME_MS = 1500

/** How much better (in winning chances, −1…1) the best move must be than the second best. */
export const ONLY_MOVE_MARGIN = 0.4

/** At most this many moves for the player, so puzzles stay puzzles rather than games. */
const MAX_PLAYER_MOVES = 4

/** The best move must leave the player at least roughly level; saving a lost game is no lesson. */
const MIN_RESULT = -0.1

export interface PuzzleEngine {
  analyse(fen: string, options: AnalyseOptions): Promise<EngineAnalysis>
}

/** Whether `best` is the only good move for `player` when the next best scores `second`. */
export function isOnlyMove(best: Score, second: Score | undefined, player: Color): boolean {
  if (!second) return true
  const bestMates = best.kind === 'mate' && best.winner === player
  const secondMates = second.kind === 'mate' && second.winner === player
  if (bestMates && !secondMates) return true
  if (bestMates && secondMates) return false
  return chancesFor(best, player) - chancesFor(second, player) >= ONLY_MOVE_MARGIN
}

const after = (fen: string, uci: string): string | null => {
  try {
    return applyMove(fen, parseUci(uci))?.fen ?? null
  } catch {
    return null
  }
}

export async function buildPuzzle(
  candidate: PuzzleCandidate,
  engine: PuzzleEngine,
  {
    now,
    signal,
    movetimeMs = PUZZLE_MOVETIME_MS,
  }: { now: number; signal?: AbortSignal; movetimeMs?: number },
): Promise<OwnPuzzle | null> {
  const { player } = candidate
  const solution: string[] = []
  let position = candidate.startFen
  let pendingReply: string | null = null
  let finalScore: Score | null = null

  for (let turn = 0; turn < MAX_PLAYER_MOVES; turn += 1) {
    // Each step depends on the previous one: the line is discovered move by move.
    // oxlint-disable-next-line no-await-in-loop
    const analysis = await engine.analyse(position, { limits: { movetime: movetimeMs }, multiPv: 2, signal })
    const [best, second] = analysis.lines
    const move = best?.pv[0]
    if (!best || !move) break
    if (turn === 0) {
      // A position with a single legal move, or where the game move was already best, teaches nothing.
      if (!second || move === candidate.playedMove) return null
      if (chancesFor(best.score, player) < MIN_RESULT) return null
    }
    if (!isOnlyMove(best.score, second?.score, player)) break
    const next = after(position, move)
    if (!next) break
    if (pendingReply) solution.push(pendingReply)
    solution.push(move)
    finalScore = best.score
    position = next
    if (isCheckmate(position)) break
    const reply = best.pv[1]
    const replied = reply ? after(position, reply) : null
    if (!reply || !replied) break
    pendingReply = reply
    position = replied
  }

  if (solution.length === 0 || !finalScore) return null
  return {
    id: ownPuzzleId(candidate.gameId, candidate.ply),
    gameId: candidate.gameId,
    ply: candidate.ply,
    kind: candidate.kind,
    fen: candidate.setupFen,
    moves: [candidate.setupMove, ...solution],
    rating: candidate.rating,
    themes: tagThemes({
      fen: candidate.startFen,
      player,
      solution,
      finalScore,
      kind: candidate.kind,
    }),
    playedMove: candidate.playedMove,
    createdAt: now,
  }
}
