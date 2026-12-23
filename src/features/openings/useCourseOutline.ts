import { useMemo } from 'react'
import { testKey, testResultsStore } from '@/features/endgames/drills/tests'
import { usePersistentState } from '@/hooks/usePersistentState'
import type { Course } from './course'
import { courseOutline } from './outline'
import { chapterKey, memoryStore, watchedStore } from './persistence'
import { repertoireFor } from './repertoire'

/** The course's list with this player's progress, kept current while they learn. */
export function useCourseOutline(course: Course) {
  const [memory] = usePersistentState(memoryStore)
  const [tests] = usePersistentState(testResultsStore)
  const [watched] = usePersistentState(watchedStore)
  return useMemo(
    () =>
      courseOutline(course, repertoireFor(course).chapters, {
        memory,
        tests: Object.fromEntries(course.chapters.map(({ id }) => [id, tests[testKey(course.id, id)]])),
        watched: (id) => watched[chapterKey(course.id, id)] !== undefined,
      }),
    [course, memory, tests, watched],
  )
}
