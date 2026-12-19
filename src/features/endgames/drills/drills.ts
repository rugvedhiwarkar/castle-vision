import { applyMove, legalMoveCount } from '@/lib/chess/position'
import { parseUci } from '@/lib/chess/uci'
import { pick, type Rng } from '@/lib/random'
import type { Ending, PlayoutGoal } from '../catalogue'
import { chooseDefence, goodMoves, judgeMove } from '../playout/judge'
import type { Analyse } from '../playout/playout'
import { NoPositionError, startingPosition, type Measure } from '../positions'
import type { TablebaseAnswer, TablebaseMove } from '../tablebase/tablebase'

/**
 * Endgame drills (docs/plans/endgame-course.md, "Inside a chapter"): find one move. Any move
 * that keeps the result counts; one clearly slower than the best still counts, with a word
 * about the quicker move, and one far slower counts as a miss.
 */

/** Plies over the fastest mate still graded as the best move. */
export const SAME_SPEED_PLIES = 2
/** Plies over the fastest mate beyond which a winning move is too slow to count. */
export const TOO_SLOW_PLIES = 8

export type DrillVerdict =
  | { kind: 'best' }
  /** Keeps the result, but `plies` slower than the fastest move. */
  | { kind: 'slower'; plies: number }
  | { kind: 'too-slow'; plies: number }
  | { kind: 'spoils' }

export const isCorrect = (verdict: DrillVerdict): boolean =>
  verdict.kind === 'best' || verdict.kind === 'slower'

/** Judges `uci` from the answer for the drill position (player to move). */
export function judgeDrillMove(goal: PlayoutGoal, answer: TablebaseAnswer, uci: string): DrillVerdict {
  const move = answer.moves.find((candidate) => candidate.uci === uci)
  const good = goodMoves(goal, answer)
  if (!move || !good.some((candidate) => candidate.uci === uci)) return { kind: 'spoils' }
  // Speed counts only for mates measured to mate: distances to the next pawn move say little.
  const fastest = good[0]?.dtm
  if (goal.kind !== 'mate' || move.dtm === null || fastest === null || fastest === undefined)
    return { kind: 'best' }
  const plies = move.dtm - fastest
  if (plies <= SAME_SPEED_PLIES) return { kind: 'best' }
  return plies <= TOO_SLOW_PLIES ? { kind: 'slower', plies } : { kind: 'too-slow', plies }
}

/** The move the drill wanted: the fastest that achieves the goal. */
export const bestDrillMove = (goal: PlayoutGoal, answer: TablebaseAnswer): TablebaseMove | null =>
  goodMoves(goal, answer)[0] ?? null

/** Moves a line from a fixed start is followed before it is cut short. */
const LINE_LIMIT = 40

/**
 * The player-to-move positions of a perfect line from `fen`, each with the share of legal
 * moves that keep the result (the fewer, the more instructive the moment).
 */
export async function perfectLine(
  fen: string,
  goal: PlayoutGoal,
  analyse: Analyse,
  rng: Rng,
): Promise<{ fen: string; goodShare: number }[]> {
  const positions: { fen: string; goodShare: number }[] = []
  let position = fen
  for (let playerMoves = 1; playerMoves <= LINE_LIMIT; playerMoves++) {
    // Each step depends on the last, so the analyses run one after another.
    // oxlint-disable-next-line no-await-in-loop
    const answer = await analyse(position)
    const move = goodMoves(goal, answer)[0]
    if (!move) break
    positions.push({ fen: position, goodShare: goodMoves(goal, answer).length / legalMoveCount(position) })
    const fenAfter = applyMove(position, parseUci(move.uci))?.fen
    if (!fenAfter) break
    // oxlint-disable-next-line no-await-in-loop
    const after = await analyse(fenAfter)
    if (judgeMove(goal, { uci: move.uci, fenAfter, after, playerMoves }).kind !== 'keeps') break
    const reply = applyMove(fenAfter, parseUci(chooseDefence(after, rng).uci))?.fen
    if (!reply) break
    position = reply
  }
  return positions
}

/** A position where at most this share of the legal moves works is a key moment. */
const KEY_MOMENT_SHARE = 0.5
/**
 * Lines played before settling for one without a key moment. Some lines from a random start
 * never get critical (a queen far ahead of a slow pawn), and each line takes well under a second.
 */
const LINE_ATTEMPTS = 5

/** A drill position for `ending`: random near the goal, or a key moment of a perfect line. */
export async function drillPosition(
  ending: Ending,
  rng: Rng,
  measure: Measure,
  analyse: Analyse,
): Promise<string> {
  const { drills, source } = ending
  if (drills.kind === 'random') {
    if (source.kind !== 'random') throw new Error(`${ending.id}: random drills need random positions`)
    const band = {
      minPlies: drills.minPlies ?? source.minPlies,
      maxPlies: drills.maxPlies ?? source.maxPlies,
      maxGood: drills.maxGood ?? source.maxGood,
    }
    return startingPosition({ ...ending, source: { ...source, ...band } }, rng, measure)
  }
  if (drills.kind === 'start') return startingPosition(ending, rng, measure)
  let fallback: { fen: string }[] = []
  for (let attempt = 0; attempt < LINE_ATTEMPTS; attempt++) {
    // Lines are tried one at a time until one has a key moment; most do at once.
    const start =
      // oxlint-disable-next-line no-await-in-loop -- each attempt is only needed if the last failed
      source.kind === 'fixed' ? pick(source.fens, rng) : await startingPosition(ending, rng, measure)
    // oxlint-disable-next-line no-await-in-loop
    const line = await perfectLine(start, ending.goal, analyse, rng)
    const keyMoments = line.filter(({ goodShare }) => goodShare <= KEY_MOMENT_SHARE)
    if (keyMoments.length > 0) return pick(keyMoments, rng).fen
    if (fallback.length === 0) fallback = line
  }
  const settled = fallback.length > 0 ? pick(fallback, rng).fen : undefined
  if (settled === undefined) throw new NoPositionError(`No ${ending.id} line in ${LINE_ATTEMPTS} attempts`)
  return settled
}
