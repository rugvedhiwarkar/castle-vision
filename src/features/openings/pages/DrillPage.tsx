import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { defaultRng } from '@/lib/random'
import { DrillSession } from '../components/DrillSession'
import { NothingDue } from '../components/NothingDue'
import type { Course } from '../course'
import { findCourse } from '../courses'
import { dueItems, practiceItems } from '../drill'
import { coursePath, drillPath, lessonPath } from '../paths'
import { memoryStore } from '../persistence'
import type { Memory } from '../srs'
import { repertoireFor } from '../repertoire'

/** Moves per practice session. */
const PRACTICE_SIZE = 20

export function DrillPage() {
  const { courseId = '' } = useParams()
  const [params] = useSearchParams()
  const course = findCourse(courseId)
  if (!course) return null
  const practice = params.get('mode') === 'practice'
  return <CourseDrill key={`${course.id}:${practice}`} course={course} practice={practice} />
}

function CourseDrill({ course, practice }: { course: Course; practice: boolean }) {
  const [items] = useState(() =>
    practice
      ? practiceItems(course, memoryStore.get(), defaultRng, PRACTICE_SIZE)
      : dueItems([course], memoryStore.get(), Date.now()),
  )
  const back = { href: coursePath(course.id), label: course.title }
  const title = practice ? `Practise: ${course.title}` : `Review: ${course.title}`

  if (items.length > 0) return <DrillSession items={items} record={!practice} title={title} back={back} />

  const memory = memoryStore.get()
  const repertoire = repertoireFor(course)
  const courseMemory: Record<string, Memory> = {}
  for (const card of repertoire.cards) {
    const entry = card.reviewed ? memory[card.id] : undefined
    if (entry) courseMemory[card.id] = entry
  }
  const firstChapter = repertoire.chapters[0]?.chapter.id
  const learnt = Object.keys(courseMemory).length > 0

  return (
    <NothingDue title={title} memory={courseMemory} back={back}>
      {learnt && !practice && (
        <ButtonLink to={drillPath(course.id, true)} variant="primary">
          Practise anyway
        </ButtonLink>
      )}
      {!learnt && firstChapter && (
        <ButtonLink to={lessonPath(course.id, firstChapter)} variant="primary">
          Start the first lesson
        </ButtonLink>
      )}
    </NothingDue>
  )
}
