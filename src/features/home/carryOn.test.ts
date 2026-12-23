import { describe, expect, it } from 'vitest'
import type { Course } from '@/features/openings/course'
import type { CompiledChapter } from '@/features/openings/repertoire'
import type { Memory } from '@/features/openings/srs'
import { lessonToCarryOn } from './carryOn'

const course = (id: string, min: number, max: number) =>
  ({
    id,
    level: { min, max },
    chapters: [{ id: 'a' }, { id: 'b' }, { id: 'planned' }],
  }) as unknown as Course

const EASY = course('easy', 0, 800)
const HARD = course('hard', 1200, 1800)

/** Two written chapters of one card each. */
const offer = (of: Course, memory: Record<string, number>) => ({
  course: of,
  chapters: of.chapters.slice(0, 2).map((chapter, index) => ({
    chapter,
    cards: [{ id: `${of.id}${index + 1}` }],
  })) as unknown as CompiledChapter[],
  record: {
    memory: Object.fromEntries(
      Object.entries(memory).map(([id, lastReviewAt]) => [id, { lastReviewAt } as Memory]),
    ),
    tests: {},
    watched: () => false,
  },
})

/** Two chapters, the first sharing a position with the other course. */
const sharing = (own: string) => [
  { chapter: { id: 'a' }, cards: [{ id: 'shared' }, { id: `${own}1` }] },
  { chapter: { id: 'b' }, cards: [{ id: `${own}2` }] },
]

const pick = (memory: Record<string, number>, rating: number | null = null) => {
  const lesson = lessonToCarryOn([offer(EASY, memory), offer(HARD, memory)], rating)
  return lesson && [lesson.course.id, lesson.entry.chapter.id, lesson.number, lesson.total, lesson.started]
}

describe('lessonToCarryOn', () => {
  it('goes on in the course studied last', () => {
    expect(pick({ easy1: 5, hard1: 9 })).toEqual(['hard', 'b', 2, 2, true])
    expect(pick({ easy1: 9, hard1: 5 })).toEqual(['easy', 'b', 2, 2, true])
  })

  it('leaves a finished course for one still open', () => {
    expect(pick({ easy1: 5, hard1: 8, hard2: 9 })).toEqual(['easy', 'b', 2, 2, true])
  })

  it('suggests a course for the player’s rating before any is begun', () => {
    expect(pick({}, 1500)).toEqual(['hard', 'a', 1, 2, false])
    expect(pick({})).toEqual(['easy', 'a', 1, 2, false])
  })

  it('has nothing to offer once every course is finished', () => {
    expect(pick({ easy1: 1, easy2: 1, hard1: 1, hard2: 1 })).toBeNull()
  })

  it('takes the course with more learnt when both share the last position', () => {
    const memory = { shared: 9, hard1: 3 }
    const lesson = lessonToCarryOn(
      [
        { ...offer(EASY, memory), chapters: sharing('easy') as unknown as CompiledChapter[] },
        { ...offer(HARD, memory), chapters: sharing('hard') as unknown as CompiledChapter[] },
      ],
      null,
    )
    expect(lesson?.course.id).toBe('hard')
  })
})
