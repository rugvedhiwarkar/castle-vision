import {
  useScoredRun,
  type ExerciseRules,
  type ScoredAnswer,
  type ScoredRunOptions,
} from '@/features/exercises/useScoredRun'
import { principleById } from './catalogue'
import type { Exercise } from './exercises'
import { exerciseHintSquares, judgeExercise, rightMoves, type ExerciseVerdict } from './judge'
import { EXERCISE_PROMPTS, exerciseRemark } from './words'

/** One answered exercise, as the summary lists it. */
export type ExerciseAnswer = ScoredAnswer<Exercise, ExerciseVerdict>

export type ExerciseRunOptions = ScoredRunOptions<Exercise, ExerciseVerdict>

const firstPrinciple = (exercise: Exercise) => principleById(exercise.principles[0] ?? 'centre-pawn')

const RULES: ExerciseRules<Exercise, ExerciseVerdict> = {
  judge: judgeExercise,
  rightMove: (exercise) => rightMoves(exercise)[0],
  hintSquares: exerciseHintSquares,
  remark: exerciseRemark,
}

/**
 * Runs opening exercises one after another: find the principled move, with a hint on request,
 * judged at once from the stored engine scores. Remount (with a `key`) for a new session.
 */
export function useExerciseRun(queue: readonly Exercise[], options: ExerciseRunOptions = {}) {
  const run = useScoredRun(queue, RULES, options)
  const principle = run.exercise ? firstPrinciple(run.exercise) : null
  return { ...run, principle, prompt: principle ? EXERCISE_PROMPTS[principle.id] : '' }
}
