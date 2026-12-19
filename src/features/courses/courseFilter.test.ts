import { describe, expect, it } from 'vitest'
import type { Course } from '@/features/openings/course'
import {
  NO_FILTER,
  courseStatus,
  filterCourses,
  isFiltering,
  matchesQuery,
  readFilter,
  suitedFirst,
  writeFilter,
  type CourseStatus,
} from './courseFilter'

const course = (id: string, overrides: Partial<Course> = {}): Course => ({
  id,
  title: id,
  category: 'openings',
  kind: 'repertoire',
  side: 'white',
  level: { min: 400, max: 3000 },
  tagline: '',
  description: '',
  chapters: [],
  ...overrides,
})

const vienna = course('vienna', {
  title: 'The Vienna Game',
  tagline: '1.e4 with Nc3 and f4',
  chapters: [{ id: 'scandi', title: 'Scandinavian: Mieses-Kotrč', summary: '' }],
})
const fundamentals = course('fundamentals', {
  title: 'Endgame Fundamentals',
  category: 'endgames',
  kind: 'lessons',
})

describe('courseStatus', () => {
  it('tells new, started and finished courses apart', () => {
    expect(courseStatus({ learnt: 0, total: 10 })).toBe('new')
    expect(courseStatus({ learnt: 3, total: 10 })).toBe('started')
    expect(courseStatus({ learnt: 10, total: 10 })).toBe('finished')
    expect(courseStatus({ learnt: 0, total: 0 })).toBe('new')
  })
})

describe('matchesQuery', () => {
  it('finds every word anywhere in the title, texts or chapter titles', () => {
    expect(matchesQuery(vienna, '')).toBe(true)
    expect(matchesQuery(vienna, 'vienna')).toBe(true)
    expect(matchesQuery(vienna, 'NC3 game')).toBe(true)
    expect(matchesQuery(vienna, 'vienna endgame')).toBe(false)
  })

  it('ignores case and accents', () => {
    expect(matchesQuery(vienna, 'kotrc')).toBe(true)
    expect(matchesQuery(vienna, 'KOTRČ')).toBe(true)
  })
})

describe('filterCourses', () => {
  const statuses: Record<string, CourseStatus> = { vienna: 'started', fundamentals: 'new' }
  const statusOf = (c: Course) => statuses[c.id] ?? 'new'
  const courses = [vienna, fundamentals]

  it('combines category, progress and search', () => {
    expect(filterCourses(courses, NO_FILTER, statusOf)).toEqual(courses)
    expect(filterCourses(courses, { ...NO_FILTER, category: 'endgames' }, statusOf)).toEqual([fundamentals])
    expect(filterCourses(courses, { ...NO_FILTER, status: 'started' }, statusOf)).toEqual([vienna])
    expect(filterCourses(courses, { ...NO_FILTER, category: 'endgames', query: 'vienna' }, statusOf)).toEqual(
      [],
    )
  })
})

describe('the filter in the address', () => {
  const categories = ['openings', 'endgames'] as const

  it('round-trips, leaving out what shows everything', () => {
    const filter = { query: 'gambit', category: 'openings', status: 'finished' } as const
    expect(readFilter(writeFilter(filter), categories)).toEqual(filter)
    expect(writeFilter(NO_FILTER).toString()).toBe('')
  })

  it('shows everything for unknown or unoffered values', () => {
    const params = new URLSearchParams('category=strategy&status=bogus')
    expect(readFilter(params, categories)).toEqual(NO_FILTER)
  })

  it('knows when anything is filtered out', () => {
    expect(isFiltering(NO_FILTER)).toBe(false)
    expect(isFiltering({ ...NO_FILTER, query: '  ' })).toBe(false)
    expect(isFiltering({ ...NO_FILTER, status: 'new' })).toBe(true)
  })
})

describe('suitedFirst', () => {
  const beginners = course('beginners', { level: { min: 400, max: 1200 } })
  const club = course('club', { level: { min: 1200, max: 2000 } })

  it('lists the courses written for the level first, keeping the order otherwise', () => {
    expect(suitedFirst([club, beginners], 800).map((each) => each.id)).toEqual(['beginners', 'club'])
    expect(suitedFirst([beginners, club], 1600).map((each) => each.id)).toEqual(['club', 'beginners'])
    expect(suitedFirst([club, beginners], 1200).map((each) => each.id)).toEqual(['club', 'beginners'])
  })

  it('keeps the catalogue order while the level is unknown', () => {
    expect(suitedFirst([club, beginners], null).map((each) => each.id)).toEqual(['club', 'beginners'])
  })
})
