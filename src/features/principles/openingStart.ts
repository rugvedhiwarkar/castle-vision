import type { Course, OpeningStart } from '@/features/openings/course'
import { applySan, INITIAL_FEN } from '@/lib/chess/position'
import type { UciMove } from '@/lib/chess/uci'
import type { PrincipleId } from './catalogue'

/**
 * Play-outs from a named opening (docs/plans/opening-principles-advanced-course.md, "Inside a
 * chapter"): the opening's moves are played for the player, then the game goes on against Maia to
 * a set move, judged by the engine on what the opening gave.
 */

export interface OpeningStartPosition extends OpeningStart {
  /** The position after the opening's moves, with the player to move. */
  fen: string
  /** The opening's last move, shown on the board. */
  lastMove: UciMove | null
  /** The player's moves until the game stops. */
  playerMoves: number
}

/** Plays out `start`'s moves; throws a RangeError when one is illegal or the game is already over. */
export function openingStartPosition(start: OpeningStart): OpeningStartPosition {
  let fen = INITIAL_FEN
  let lastMove: UciMove | null = null
  for (const san of start.moves) {
    const applied = applySan(fen, san)
    if (!applied) throw new RangeError(`${start.name}: ${san} is not legal after ${start.moves.join(' ')}`)
    fen = applied.fen
    lastMove = applied.uci
  }
  const fullMove = Number(fen.split(' ')[5] ?? 1)
  const playerMoves = start.untilMove - fullMove + 1
  if (playerMoves < 1) throw new RangeError(`${start.name}: the game is over by move ${start.untilMove}`)
  return { ...start, fen, lastMove, playerMoves }
}

/**
 * The named opening a play-out of `rule` starts from: the chapter's, when it is named and has one,
 * otherwise that of the first chapter that teaches the rule and has one. Null for a rule practised
 * from the first move.
 */
export function findOpeningStart(
  courses: readonly Course[],
  rule: PrincipleId,
  chapter?: { courseId: string; chapterId: string } | null,
): OpeningStart | null {
  const named = chapter
    ? courses
        .find((course) => course.id === chapter.courseId)
        ?.chapters.find((candidate) => candidate.id === chapter.chapterId)
    : undefined
  if (named?.principles?.opening) return named.principles.opening
  for (const course of courses)
    for (const candidate of course.chapters)
      if (candidate.principles?.rules.includes(rule) && candidate.principles.opening)
        return candidate.principles.opening
  return null
}
