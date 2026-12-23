import { suitedFirst } from '@/features/courses/courseFilter'
import type { Course } from '@/features/openings/course'
import {
  chapterToContinue,
  courseOutline,
  type CourseRecord,
  type OutlineChapter,
} from '@/features/openings/outline'
import type { MemoryBook } from '@/features/openings/progress'
import type { CompiledChapter } from '@/features/openings/repertoire'

export interface CarryOn {
  course: Course
  entry: OutlineChapter
  /** The chapter's place in the course, from 1, among all of them. */
  number: number
  total: number
  /** False for a course suggested to someone who has not begun one. */
  started: boolean
}

export interface CourseToCarryOn {
  course: Course
  chapters: readonly CompiledChapter[]
  record: CourseRecord
}

/** When the course was last studied, and how many of its positions are learnt. */
function studyOf(chapters: readonly CompiledChapter[], memory: MemoryBook) {
  const reviews = chapters.flatMap(({ cards }) => cards.flatMap(({ id }) => memory[id]?.lastReviewAt ?? []))
  return { at: reviews.reduce((latest, at) => Math.max(latest, at), 0), learnt: reviews.length }
}

/**
 * The lesson to go on with: the next one in the unfinished course studied last, or the first of a course that suits
 * the player's rating. Null once every course is finished.
 */
export function lessonToCarryOn(courses: readonly CourseToCarryOn[], rating: number | null): CarryOn | null {
  const open = courses
    .map(({ course, chapters, record }) => ({
      course,
      outline: courseOutline(course, chapters, record),
      studied: studyOf(chapters, record.memory),
    }))
    .filter(({ outline }) => outline.chapters.some(({ status }) => status === 'new' || status === 'started'))
  const begun = open.filter(({ outline, studied }) => studied.learnt > 0 || outline.done > 0)
  // Courses share positions, so one move can count as studied in two: the one with more learnt is meant.
  const latest = begun.toSorted(
    (a, b) => b.studied.at - a.studied.at || b.studied.learnt - a.studied.learnt,
  )[0]
  const suited = suitedFirst(
    open.map(({ course }) => course),
    rating,
  )[0]
  const chosen = latest ?? open.find(({ course }) => course === suited)
  const entry = chosen && chapterToContinue(chosen.outline)
  if (!chosen || !entry) return null
  const written = chosen.outline.chapters.filter(({ status }) => status !== 'planned')
  return {
    course: chosen.course,
    entry,
    number: written.indexOf(entry) + 1,
    total: written.length,
    started: latest !== undefined,
  }
}
