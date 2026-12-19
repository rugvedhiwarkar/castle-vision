import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { findCourse } from '@/features/openings/courses'
import { coursePath, lessonPath } from '@/features/openings/paths'
import { BasicsScreen } from '../components/BasicsScreen'
import { BasicsSummary } from '../components/BasicsSummary'
import { afterSession, basicsCardsStore } from '../practice'
import type { BasicsAnswer } from '../run'
import { basicsSet } from '../sets'
import { useBasicsRun } from '../useBasicsRun'
import type { BasicsExercise } from '../exercises'

const record = (answers: readonly BasicsAnswer[]) =>
  basicsCardsStore.set((cards) => afterSession(cards, answers, Date.now()))

/** `/courses/:courseId/basics/:chapterId`: a First Moves chapter's exercises, in order. */
export function BasicsPracticePage() {
  const { courseId = '', chapterId = '' } = useParams()
  const [session, setSession] = useState(0)
  const course = findCourse(courseId)
  const index = course?.chapters.findIndex((candidate) => candidate.id === chapterId) ?? -1
  const chapter = course?.chapters[index]
  const set = chapter?.basics?.exercises
  if (!course || !chapter || !set) return <Navigate to="/courses" replace />
  const following = course.chapters.slice(index + 1).find((candidate) => candidate.pgn)
  return (
    <Practice
      key={session}
      queue={basicsSet(set)}
      title={`${chapter.title}: practice`}
      back={{ to: coursePath(course.id), label: course.title }}
      again={() => setSession((n) => n + 1)}
      next={
        following ? { to: lessonPath(course.id, following.id), label: `Next: ${following.title}` } : undefined
      }
    />
  )
}

interface PracticeProps {
  queue: readonly BasicsExercise[]
  title: string
  back: { to: string; label: string }
  again: () => void
  next?: { to: string; label: string }
}

function Practice({ queue, title, back, again, next }: PracticeProps) {
  const run = useBasicsRun(queue, { onFinish: record })
  return (
    <BasicsScreen
      run={run}
      title={title}
      back={back}
      summary={
        <BasicsSummary
          answers={run.answers}
          back={back}
          again={{ label: 'Practise again', onClick: again }}
          next={next}
        />
      }
    />
  )
}
