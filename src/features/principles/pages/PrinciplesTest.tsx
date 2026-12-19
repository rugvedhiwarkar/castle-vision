import { use, useState } from 'react'
import { recordTest, testResultsStore } from '@/features/endgames/drills/tests'
import type { Course } from '@/features/openings/course'
import { coursePath } from '@/features/openings/paths'
import { defaultRng } from '@/lib/random'
import type { PrincipleId } from '../catalogue'
import { ExerciseScreen } from '../components/ExerciseScreen'
import { ExerciseSummary } from '../components/ExerciseSummary'
import { loadExercises, testExercises } from '../exercises'
import { recordSession } from '../persistence'
import { useExerciseRun, type ExerciseAnswer } from '../useExerciseRun'

interface PrinciplesTestProps {
  course: Course
  title: string
  resultKey: string
  rules: readonly PrincipleId[]
  positions: number
  again: () => void
}

/** Keeps the score; each rule the test caught out comes back for review. */
function record(resultKey: string, answers: readonly ExerciseAnswer[]) {
  const right = answers.filter(({ outcome }) => outcome === 'right').length
  testResultsStore.set((results) => recordTest(results, resultKey, right, answers.length))
  recordSession(answers, Date.now())
}

export function PrinciplesTest({ course, title, resultKey, rules, positions, again }: PrinciplesTestProps) {
  const pool = use(loadExercises())
  const [queue] = useState(() => testExercises(defaultRng, pool, rules, positions))
  const run = useExerciseRun(queue, { onFinish: (answers) => record(resultKey, answers) })
  const back = { to: coursePath(course.id), label: course.title }
  return (
    <ExerciseScreen
      run={run}
      title={title}
      back={back}
      summary={
        <ExerciseSummary
          answers={run.answers}
          back={back}
          again={{ label: 'Take it again', onClick: again }}
        />
      }
    />
  )
}
