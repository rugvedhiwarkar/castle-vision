import { useState } from 'react'
import { recordTest, testResultsStore } from '@/features/endgames/drills/tests'
import { ScoredExerciseScreen } from '@/features/exercises/ScoredExerciseScreen'
import { useScoredRun, type ExerciseRules, type ScoredAnswer } from '@/features/exercises/useScoredRun'
import { PracticeSummary } from '@/features/middlegame/components/PracticeSummary'
import { defaultRng } from '@/lib/random'
import type { Course } from '../course'
import { coursePath } from '../paths'
import { memoryStore } from '../persistence'
import { repertoireFor } from '../repertoire'
import {
  judgeRepertoireMove,
  repertoireHintSquares,
  repertoireRemark,
  repertoireTest,
  repertoireTestPool,
  type RepertoireExercise,
  type RepertoireVerdict,
} from '../repertoireTest'
import { review } from '../srs'

type RepertoireAnswer = ScoredAnswer<RepertoireExercise, RepertoireVerdict>

const RULES: ExerciseRules<RepertoireExercise, RepertoireVerdict> = {
  judge: judgeRepertoireMove,
  rightMove: (exercise) => exercise.move,
  hintSquares: repertoireHintSquares,
  remark: repertoireRemark,
}

/** Keeps the score, and sends every learnt move the test caught out back to the daily review. */
function record(resultKey: string, answers: readonly RepertoireAnswer[]) {
  const right = answers.filter(({ outcome }) => outcome === 'right').length
  testResultsStore.set((results) => recordTest(results, resultKey, right, answers.length))
  const now = Date.now()
  memoryStore.set((memory) => {
    const next = { ...memory }
    for (const { exercise, outcome } of answers) {
      const learnt = next[exercise.id]
      // A move not yet learnt is left for the trainer to introduce in its turn.
      if (outcome === 'miss' && learnt) next[exercise.id] = review(learnt, 'again', now)
    }
    return next
  })
}

interface RepertoireTestProps {
  course: Course
  title: string
  resultKey: string
  chapters: readonly string[]
  positions: number
  again: () => void
}

/** A repertoire test: the course's own positions, mixed, with no lesson around them. */
export function RepertoireTest({
  course,
  title,
  resultKey,
  chapters,
  positions,
  again,
}: RepertoireTestProps) {
  const [queue] = useState(() =>
    repertoireTest(repertoireTestPool(repertoireFor(course), chapters), positions, defaultRng),
  )
  const run = useScoredRun(queue, RULES, { onFinish: (answers) => record(resultKey, answers) })
  const back = { to: coursePath(course.id), label: course.title }
  const right = run.answers.filter(({ outcome }) => outcome === 'right').length
  return (
    <ScoredExerciseScreen
      run={run}
      title={title}
      back={back}
      prompt="Play the course’s move."
      coachIdle="No lesson to lean on now. Which move does the course play here?"
      coachHinted="I’ve lit up the piece to move. Where does it go?"
      summary={
        <PracticeSummary
          score={`${right} of ${run.answers.length} right`}
          lines={run.answers.map(({ exercise, outcome }, index) => ({
            id: exercise.id,
            text: `Position ${index + 1}: ${outcome === 'right' ? 'right' : 'missed'}`,
            good: outcome === 'right',
          }))}
          back={back}
          again={{ label: 'Take it again', onClick: again }}
        />
      }
    />
  )
}
