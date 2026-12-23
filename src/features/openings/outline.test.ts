import { describe, expect, it } from 'vitest'
import type { CourseChapter } from './course'
import { COURSES } from './courses'
import { chapterPath, chapterToContinue, courseOutline, isPart, type CourseRecord } from './outline'
import type { CompiledChapter } from './repertoire'
import type { Memory } from './srs'

const chapter = (id: string, more: Partial<CourseChapter> = {}): CourseChapter => ({
  id,
  title: id,
  summary: '',
  ...more,
})
const compiled = (id: string, cards: string[]) =>
  ({ chapter: { id }, cards: cards.map((card) => ({ id: card })) }) as unknown as CompiledChapter

const course = {
  chapters: [
    chapter('demo', { demo: true }),
    chapter('a'),
    chapter('b'),
    chapter('test', { test: { positions: 5 } }),
    chapter('later'),
  ],
  parts: [{ title: 'Part', chapters: ['a', 'b', 'test'] }],
}
const lessons = [compiled('demo', []), compiled('a', ['1', '2']), compiled('b', ['3', '4'])]
const nothing: CourseRecord = { memory: {}, tests: {}, watched: () => false }
const learnt = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, {} as Memory]))
const statuses = (record: CourseRecord) =>
  courseOutline(course, lessons, record).chapters.map(({ status }) => status)

describe('courseOutline', () => {
  it('starts with everything new, and lists what is still to be written', () => {
    expect(statuses(nothing)).toEqual(['new', 'new', 'new', 'new', 'planned'])
  })

  it('ticks a lesson once every move is learnt, a test once taken and a demo once watched', () => {
    const record: CourseRecord = {
      memory: learnt('1', '2', '3'),
      tests: { test: { best: 2, last: 2, total: 5, attempts: 1 } },
      watched: (id) => id === 'demo',
    }
    expect(statuses(record)).toEqual(['done', 'done', 'started', 'done', 'planned'])
    expect(courseOutline(course, lessons, record).done).toBe(3)
  })

  it('folds a part where its first chapter stands, with its own count', () => {
    const { items } = courseOutline(course, lessons, { ...nothing, memory: learnt('1', '2') })
    expect(items.map((item) => (isPart(item) ? item.title : item.chapter.id))).toEqual([
      'demo',
      'Part',
      'later',
    ])
    expect(items.find(isPart)).toMatchObject({ done: 1, chapters: { length: 3 } })
  })

  it('goes on with the first unfinished chapter, and starts over when only unwritten ones are left', () => {
    const next = courseOutline(course, lessons, { ...nothing, watched: () => true, memory: learnt('1') })
    expect(chapterToContinue(next)?.chapter.id).toBe('a')
    const all = courseOutline(course, lessons, {
      memory: learnt('1', '2', '3', '4'),
      tests: { test: { best: 5, last: 5, total: 5, attempts: 1 } },
      watched: () => true,
    })
    expect(chapterToContinue(all)?.chapter.id).toBe('demo')
  })
})

it('opens a lesson to learn, replays a finished one and sends a test to its page', () => {
  expect(chapterPath('c', { chapter: chapter('a'), status: 'started' })).toBe('/courses/c/learn/a')
  expect(chapterPath('c', { chapter: chapter('a'), status: 'done' })).toBe('/courses/c/learn/a?mode=replay')
  expect(chapterPath('c', { chapter: chapter('test', { test: { positions: 5 } }), status: 'done' })).toBe(
    '/courses/c/test/test',
  )
})

for (const real of COURSES) {
  it(`${real.id}: its parts are runs of neighbouring chapters, none in two`, () => {
    const order = real.chapters.map(({ id }) => id)
    const inParts = (real.parts ?? []).flatMap(({ chapters }) => chapters)
    expect(new Set(inParts).size).toBe(inParts.length)
    for (const part of real.parts ?? []) {
      const start = order.indexOf(part.chapters[0] ?? '')
      expect(order.slice(start, start + part.chapters.length)).toEqual(part.chapters)
    }
  })
}
