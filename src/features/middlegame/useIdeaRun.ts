import {
  useScoredRun,
  type ExerciseRules,
  type ScoredAnswer,
  type ScoredRunOptions,
} from '@/features/exercises/useScoredRun'
import { applyMove } from '@/lib/chess/position'
import { parseUci, toUci } from '@/lib/chess/uci'
import { ideaHintSquares, judgeIdea, rightIdeaMoves, type IdeaExercise, type IdeaVerdict } from './exercises'
import { IDEA_PROMPTS, ideaRemark } from './words'

export type IdeaAnswer = ScoredAnswer<IdeaExercise, IdeaVerdict>

const RULES: ExerciseRules<IdeaExercise, IdeaVerdict> = {
  judge: judgeIdea,
  rightMove: (exercise) => rightIdeaMoves(exercise)[0],
  hintSquares: ideaHintSquares,
  remark: ideaRemark,
  // A player who walks into the trap sees what answers it.
  answerShapes: ({ fen, trap }, played) => {
    if (!trap?.reply || toUci(played) !== trap.move || !applyMove(fen, played)) return []
    const reply = parseUci(trap.reply)
    return [{ orig: reply.from, dest: reply.to, brush: 'red' }]
  },
}

/** Runs the course's "find the move" exercises. Remount (with a `key`) for a new session. */
export function useIdeaRun(
  queue: readonly IdeaExercise[],
  options: ScoredRunOptions<IdeaExercise, IdeaVerdict> = {},
) {
  const run = useScoredRun(queue, RULES, options)
  return { ...run, prompt: run.exercise ? IDEA_PROMPTS[run.exercise.idea] : '' }
}
