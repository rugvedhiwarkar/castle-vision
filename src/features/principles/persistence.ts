import { afterPractice, conceptCardStore } from '@/features/cards/conceptCards'
import { mergeResults, playoutResultsSchema } from '@/features/endgames/persistence'
import type { Grade } from '@/features/openings/srs'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import type { ExerciseOutcome } from './judge'
import type { PrincipleId } from './catalogue'

/**
 * What the opening principles keep: a concept card per rule (docs/plans/opening-principles-course.md,
 * "Review"), and play-out results per rule for the practice page, in the endgames' shape.
 */

export const principleCardsStore = conceptCardStore('principles.cards')

export const principleResultsStore = createPersistentStore({
  key: 'principles.results',
  cloud: true,
  version: 1,
  schema: playoutResultsSchema,
  fallback: {},
  merge: mergeResults,
})

export { recordResult } from '@/features/endgames/persistence'

/** The rules an exercise session missed: each exercise counts for its first rule. */
export const missedRules = (
  answers: readonly { exercise: { principles: readonly PrincipleId[] }; outcome: ExerciseOutcome }[],
): PrincipleId[] => [
  ...new Set(
    answers.flatMap(({ exercise, outcome }) =>
      outcome === 'miss' && exercise.principles[0] ? [exercise.principles[0]] : [],
    ),
  ),
]

/** After a session, each rule missed lapses its card once, so the review brings it back. */
export function recordSession(answers: Parameters<typeof missedRules>[0], now: number): void {
  const missed = missedRules(answers)
  principleCardsStore.set((cards) => missed.reduce((all, rule) => afterPractice(all, rule, true, now), cards))
}

/** How a review answer grades the rule's card: the rule's move good, a playable one hard, a miss again. */
export const reviewGrade = (outcome: ExerciseOutcome): Grade =>
  outcome === 'right' ? 'good' : outcome === 'playable' ? 'hard' : 'again'
