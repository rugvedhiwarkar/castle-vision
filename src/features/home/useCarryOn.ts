import { useMemo } from 'react'
import { testKey, testResultsStore } from '@/features/endgames/drills/tests'
import { COURSES } from '@/features/openings/courses'
import { chapterKey, memoryStore, watchedStore } from '@/features/openings/persistence'
import { repertoireFor } from '@/features/openings/repertoire'
import { usePersistentState } from '@/hooks/usePersistentState'
import { lessonToCarryOn, type CarryOn } from './carryOn'

/** The lesson Home offers to go on with, from everything this profile has learnt. */
export function useCarryOn(rating: number | null): CarryOn | null {
  const [memory] = usePersistentState(memoryStore)
  const [tests] = usePersistentState(testResultsStore)
  const [watched] = usePersistentState(watchedStore)
  return useMemo(
    () =>
      lessonToCarryOn(
        COURSES.map((course) => ({
          course,
          chapters: repertoireFor(course).chapters,
          record: {
            memory,
            tests: Object.fromEntries(course.chapters.map(({ id }) => [id, tests[testKey(course.id, id)]])),
            watched: (id) => watched[chapterKey(course.id, id)] !== undefined,
          },
        })),
        rating,
      ),
    [memory, tests, watched, rating],
  )
}
