import { useState } from 'react'
import { recordTest, testResultsStore } from '@/features/endgames/drills/tests'
import type { Course } from '@/features/openings/course'
import { coursePath } from '@/features/openings/paths'
import { defaultRng } from '@/lib/random'
import { BasicsScreen } from '../components/BasicsScreen'
import { BasicsSummary } from '../components/BasicsSummary'
import { afterSession, basicsCardsStore, rightCount, testExercises } from '../practice'
import type { BasicsAnswer } from '../run'
import { useBasicsRun } from '../useBasicsRun'

interface BasicsTestProps {
  course: Course
  title: string
  resultKey: string
  sets: readonly string[]
  positions: number
  again: () => void
}

/** Keeps the score; each rule the test caught out comes back for review. */
function record(resultKey: string, answers: readonly BasicsAnswer[]) {
  testResultsStore.set((results) => recordTest(results, resultKey, rightCount(answers), answers.length))
  basicsCardsStore.set((cards) => afterSession(cards, answers, Date.now()))
}

/** A First Moves test: exercises mixed from the chapters it covers. */
export function BasicsTest({ course, title, resultKey, sets, positions, again }: BasicsTestProps) {
  const [queue] = useState(() => testExercises(defaultRng, sets, positions))
  const run = useBasicsRun(queue, { onFinish: (answers) => record(resultKey, answers) })
  const back = { to: coursePath(course.id), label: course.title }
  return (
    <BasicsScreen
      run={run}
      title={title}
      back={back}
      summary={
        <BasicsSummary answers={run.answers} back={back} again={{ label: 'Take it again', onClick: again }} />
      }
    />
  )
}
