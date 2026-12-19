import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { dueCards } from '@/features/cards/conceptCards'
import { findCourse } from '@/features/openings/courses'
import { coursePath } from '@/features/openings/paths'
import { defaultRng } from '@/lib/random'
import { BasicsScreen } from '../components/BasicsScreen'
import { BasicsSummary } from '../components/BasicsSummary'
import { afterReview, basicsCardsStore, reviewExercises } from '../practice'
import type { BasicsAnswer } from '../run'
import { useBasicsRun } from '../useBasicsRun'

const record = (answers: readonly BasicsAnswer[]) =>
  basicsCardsStore.set((cards) => afterReview(cards, answers, Date.now()))

/** `/courses/:courseId/basics-review`: one fresh exercise for each rule that is due. */
export function BasicsReviewPage() {
  const { courseId = '' } = useParams()
  const course = findCourse(courseId)
  const [queue] = useState(() => reviewExercises(defaultRng, dueCards(basicsCardsStore.get(), Date.now())))
  const run = useBasicsRun(queue, { onFinish: record })
  if (!course) return <Navigate to="/courses" replace />
  const back = { to: coursePath(course.id), label: course.title }
  return (
    <BasicsScreen
      run={run}
      title="Review the rules"
      back={back}
      summary={
        queue.length === 0 ? (
          <p>Nothing to review right now.</p>
        ) : (
          <BasicsSummary answers={run.answers} back={back} />
        )
      }
    />
  )
}
