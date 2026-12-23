import type { Color } from '@/lib/chess/square'
import type { PrincipleId } from './catalogue'

/** The Opening practice page, in the Train menu. */
export const OPENING_PRACTICE_PATH = '/opening-practice'

/** The Opening Practice page with `rule` on its board. */
export const rulePracticePath = (rule: PrincipleId): string => `${OPENING_PRACTICE_PATH}?rule=${rule}`

/** Due principle cards, each reviewed with a fresh exercise. */
export const PRINCIPLE_REVIEW_PATH = `${OPENING_PRACTICE_PATH}/review`

/** Fresh exercises about one rule, outside the course. */
export const ruleExercisesPath = (rule: PrincipleId): string => `${OPENING_PRACTICE_PATH}/${rule}/exercises`

/**
 * A play-out against Maia with `rule` (and the rules before it) in force. `ruleBreaker`: the
 * opponent now and then breaks a rule on purpose, for the player to punish. `chapter`: the course
 * chapter it belongs to, whose named opening it starts from if it has one.
 */
export function rulePlayoutPath(
  rule: PrincipleId,
  options: { side?: Color; ruleBreaker?: boolean; chapter?: { courseId: string; chapterId: string } } = {},
): string {
  const query = new URLSearchParams()
  if (options.side === 'black') query.set('side', 'black')
  if (options.ruleBreaker) query.set('breaker', '1')
  if (options.chapter) {
    query.set('course', options.chapter.courseId)
    query.set('chapter', options.chapter.chapterId)
  }
  const search = query.toString()
  return `${OPENING_PRACTICE_PATH}/${rule}/play${search ? `?${search}` : ''}`
}

/** A course chapter's exercises, in the course's order. */
export const chapterExercisesPath = (courseId: string, chapterId: string): string =>
  `/courses/${courseId}/exercises/${chapterId}`
