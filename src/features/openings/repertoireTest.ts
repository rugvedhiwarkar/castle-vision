import type { ScoredExercise } from '@/features/exercises/useScoredRun'
import { shuffle, type Rng } from '@/lib/random'
import type { Square } from '@/lib/chess/square'
import { toUci } from '@/lib/chess/uci'
import type { Card, Repertoire } from './repertoire'

/**
 * A repertoire course's tests (docs/plans/vienna-course.md, "Extras"): positions from the
 * chapters a test names, where the player must find the course's move without the lesson's
 * help. The course has one move per position, so any other move is a miss, however playable.
 */

export interface RepertoireExercise extends ScoredExercise {
  /** The card's id, so a miss can bring the move back in the daily review. */
  id: string
  /** The course's move, in UCI. */
  move: string
  chapterId: string
  /** The course's explanation of the move. */
  comment: string
}

export interface RepertoireVerdict {
  kind: 'right' | 'miss'
}

/** Positions before the player's fourth move are too easy to test. */
export const TEST_FIRST_PLY = 6

const exerciseOf = (card: Card): RepertoireExercise => {
  const last = card.history.at(-1)
  return {
    id: card.id,
    fen: card.fen,
    ...(last ? { lastMove: toUci(last.uci) } : {}),
    move: toUci(card.uci),
    chapterId: card.chapterId,
    comment: card.comment,
  }
}

/** Every position the test may ask, from the named chapters, in teaching order. */
export function repertoireTestPool(
  repertoire: Repertoire,
  chapters: readonly string[],
): RepertoireExercise[] {
  const wanted = new Set(chapters)
  return repertoire.cards
    .filter((card) => card.reviewed && wanted.has(card.chapterId) && card.history.length >= TEST_FIRST_PLY)
    .map(exerciseOf)
}

/**
 * `count` positions, spread over the chapters: each round takes one unused position from every
 * chapter, in shuffled order, so a test of fifteen from eleven chapters touches all of them.
 */
export function repertoireTest(
  pool: readonly RepertoireExercise[],
  count: number,
  rng: Rng,
): RepertoireExercise[] {
  const byChapter = new Map<string, RepertoireExercise[]>()
  for (const exercise of shuffle(pool, rng)) {
    const list = byChapter.get(exercise.chapterId) ?? []
    list.push(exercise)
    byChapter.set(exercise.chapterId, list)
  }
  const chosen: RepertoireExercise[] = []
  const lists = shuffle([...byChapter.values()], rng)
  while (chosen.length < count && lists.some((list) => list.length > 0)) {
    for (const list of lists) {
      const next = list.pop()
      if (next && chosen.length < count) chosen.push(next)
    }
  }
  return shuffle(chosen, rng)
}

export const judgeRepertoireMove = (exercise: RepertoireExercise, uci: string): RepertoireVerdict => ({
  kind: uci === exercise.move ? 'right' : 'miss',
})

export const repertoireHintSquares = (exercise: RepertoireExercise): Square[] => [
  exercise.move.slice(0, 2) as Square,
]

/** The comment's first sentence: why the move, without the lesson's longer story. */
export function firstSentence(comment: string): string {
  const text = comment.replace(/\s+/g, ' ').trim()
  const end = text.search(/[.!?](\s|$)/)
  return end === -1 ? text : text.slice(0, end + 1)
}

/** The coach's word after an answer. */
export function repertoireRemark({
  exercise,
  verdict,
  played,
  shown,
  helped,
}: {
  exercise: RepertoireExercise
  verdict: RepertoireVerdict
  played: string
  shown: string | null
  helped: boolean
}): string {
  const why = firstSentence(exercise.comment)
  if (verdict.kind === 'right')
    return [helped ? `${played}, with the hint.` : `Right: ${played}.`, why].join(' ').trim()
  return [`Not ${played}. Our move here is ${shown ?? 'another one'}.`, why].join(' ').trim()
}
