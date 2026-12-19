import { use, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { chapterSide } from '@/features/openings/course'
import { findCourse } from '@/features/openings/courses'
import { coursePath } from '@/features/openings/paths'
import { ExerciseScreen } from '../components/ExerciseScreen'
import { ExerciseSummary } from '../components/ExerciseSummary'
import { chapterExercises, loadExercises, type Exercise } from '../exercises'
import { rulePlayoutPath } from '../paths'
import { recordSession } from '../persistence'
import { useExerciseRun } from '../useExerciseRun'

/** `/courses/:courseId/exercises/:chapterId`: a chapter's exercises, easy to hard. */
export function ChapterExercisesPage() {
  const { courseId = '', chapterId = '' } = useParams()
  const course = findCourse(courseId)
  const chapter = course?.chapters.find((candidate) => candidate.id === chapterId)
  const pool = use(loadExercises())
  const [session, setSession] = useState(0)
  if (!course || !chapter?.principles) return <Navigate to="/courses" replace />
  const [rule] = chapter.principles.rules
  return (
    <Session
      key={session}
      title={`${chapter.title}: exercises`}
      queue={chapterExercises(pool, chapter.principles.exercises)}
      back={{ to: coursePath(course.id), label: course.title }}
      next={{
        to: rulePlayoutPath(rule, {
          side: chapterSide(course, chapter),
          ruleBreaker: chapter.principles.ruleBreaker,
          chapter: { courseId: course.id, chapterId: chapter.id },
        }),
        label: 'Play it out',
      }}
      again={() => setSession((n) => n + 1)}
    />
  )
}

interface SessionProps {
  title: string
  queue: readonly Exercise[]
  back: { to: string; label: string }
  next: { to: string; label: string }
  again: () => void
}

function Session({ title, queue, back, next, again }: SessionProps) {
  const run = useExerciseRun(queue, { onFinish: (answers) => recordSession(answers, Date.now()) })
  return (
    <ExerciseScreen
      run={run}
      title={title}
      back={back}
      summary={
        <ExerciseSummary
          answers={run.answers}
          back={back}
          next={next}
          again={{ label: 'Try them again', onClick: again }}
        />
      }
    />
  )
}
