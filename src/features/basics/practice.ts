import { afterPractice, conceptCardStore, reviewCard, type ConceptCards } from '@/features/cards/conceptCards'
import { testQueue } from '@/features/endgames/drills/tests'
import type { Grade } from '@/features/openings/srs'
import { pick, shuffle, type Rng } from '@/lib/random'
import type { BasicsExercise } from './exercises'
import type { BasicsAnswer, Outcome } from './run'
import { BASICS_SETS, basicsSet } from './sets'

/**
 * Which exercises a session shows, and what it leaves behind: a concept card per chapter's set
 * (docs/plans/beginner-course.md, "Review"). A miss lapses the card, so the rule comes back in the
 * review with a fresh exercise from its set.
 */

export const basicsCardsStore = conceptCardStore('basics.cards')

const SET_OF: ReadonlyMap<string, string> = new Map(
  Object.entries(BASICS_SETS).flatMap(([set, exercises]) => exercises.map((exercise) => [exercise.id, set])),
)

/** The set (and card) an exercise belongs to. */
export const setOf = (exercise: BasicsExercise): string | undefined => SET_OF.get(exercise.id)

/**
 * `positions` exercises mixed from `sets`, as evenly as the count allows, never the same exercise
 * twice while its set has others left.
 */
export function testExercises(rng: Rng, sets: readonly string[], positions: number): BasicsExercise[] {
  const known = sets.filter((set) => basicsSet(set).length > 0)
  const left = new Map(known.map((set) => [set, shuffle(basicsSet(set), rng)]))
  return testQueue(known, positions, rng).flatMap((set) => {
    const remaining = left.get(set) ?? []
    if (remaining.length === 0) left.set(set, shuffle(basicsSet(set), rng))
    const exercise = (left.get(set) ?? []).pop()
    return exercise ? [exercise] : []
  })
}

/** One fresh exercise for each due card, in the order given. */
export const reviewExercises = (rng: Rng, due: readonly string[]): BasicsExercise[] =>
  due.flatMap((set) => {
    const exercises = basicsSet(set)
    return exercises.length > 0 ? [pick(exercises, rng)] : []
  })

/** `cards` after a practice session or test: each set missed lapses once. */
export function afterSession(
  cards: ConceptCards,
  answers: readonly BasicsAnswer[],
  now: number,
): ConceptCards {
  const missed = new Set(
    answers.flatMap(({ exercise, outcome }) => (outcome === 'miss' ? (setOf(exercise) ?? []) : [])),
  )
  return [...missed].reduce((all, set) => afterPractice(all, set, true, now), cards)
}

const GRADES: Readonly<Record<Outcome, Grade>> = { right: 'good', playable: 'hard', miss: 'again' }

/** `cards` after a review: every exercise grades its set's card. */
export const afterReview = (
  cards: ConceptCards,
  answers: readonly BasicsAnswer[],
  now: number,
): ConceptCards =>
  answers.reduce((all, { exercise, outcome }) => {
    const set = setOf(exercise)
    return set ? reviewCard(all, set, GRADES[outcome], now) : all
  }, cards)

/** "3 of 5 right": playable routes (done, but not in the fewest moves) count as right. */
export const rightCount = (answers: readonly BasicsAnswer[]): number =>
  answers.filter(({ outcome }) => outcome !== 'miss').length
