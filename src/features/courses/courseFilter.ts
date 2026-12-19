import { suitsLevel, type Course } from '@/features/openings/course'
import type { Progress } from '@/features/openings/progress'
import type { CourseCategory } from './catalogue'

export type CourseStatus = 'new' | 'started' | 'finished'

export const STATUS_LABELS: Record<CourseStatus, string> = {
  new: 'Not started',
  started: 'In progress',
  finished: 'Finished',
}

const STATUSES = Object.keys(STATUS_LABELS) as CourseStatus[]

export interface CourseFilter {
  query: string
  category: CourseCategory['id'] | 'all'
  status: CourseStatus | 'all'
}

export const NO_FILTER: CourseFilter = { query: '', category: 'all', status: 'all' }

/** A course is finished once every move is learnt; one with nothing to learn yet is new. */
export function courseStatus({ learnt, total }: Pick<Progress, 'learnt' | 'total'>): CourseStatus {
  if (learnt === 0) return 'new'
  return learnt >= total ? 'finished' : 'started'
}

/** Lower case without accents, so "kotrc" finds "Kotrč". */
const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Every word of the query must appear in the course's title, texts or chapter titles. */
export function matchesQuery(course: Course, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const haystack = fold(
    [
      course.title,
      course.tagline,
      course.description,
      ...course.chapters.map((chapter) => chapter.title),
    ].join('\n'),
  )
  return words.every((word) => haystack.includes(word))
}

export function filterCourses(
  courses: readonly Course[],
  filter: CourseFilter,
  statusOf: (course: Course) => CourseStatus,
): Course[] {
  return courses.filter(
    (course) =>
      (filter.category === 'all' || course.category === filter.category) &&
      (filter.status === 'all' || statusOf(course) === filter.status) &&
      matchesQuery(course, filter.query),
  )
}

/** The courses written for a player at `rating` first; the catalogue order while it is unknown. */
export function suitedFirst(courses: readonly Course[], rating: number | null): Course[] {
  if (rating === null) return [...courses]
  return courses.toSorted((a, b) => Number(suitsLevel(b, rating)) - Number(suitsLevel(a, rating)))
}

/**
 * The filter held in the page address (`?q=&category=&status=`), so Back and reloads keep
 * it. Unknown values fall back to showing everything rather than an empty page.
 */
export function readFilter(
  params: URLSearchParams,
  categories: readonly CourseCategory['id'][],
): CourseFilter {
  const category = params.get('category')
  const status = params.get('status')
  return {
    query: params.get('q') ?? '',
    category: categories.find((id) => id === category) ?? 'all',
    status: STATUSES.find((id) => id === status) ?? 'all',
  }
}

/** The address parameters for `filter`, leaving out every part that shows everything. */
export function writeFilter(filter: CourseFilter): URLSearchParams {
  const params = new URLSearchParams()
  if (filter.query) params.set('q', filter.query)
  if (filter.category !== 'all') params.set('category', filter.category)
  if (filter.status !== 'all') params.set('status', filter.status)
  return params
}

export const isFiltering = (filter: CourseFilter): boolean =>
  filter.query.trim() !== '' || filter.category !== 'all' || filter.status !== 'all'
