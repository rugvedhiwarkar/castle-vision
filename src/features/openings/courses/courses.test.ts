import { describe, expect, it } from 'vitest'
import { endingById } from '@/features/endgames/catalogue'
import { compileCourse } from '../repertoire'
import { COURSES, findCourse } from '.'

for (const course of COURSES) {
  describe(`course ${course.id}`, () => {
    it('compiles: every move is legal and the player never has two moves in one position', () => {
      expect(() => compileCourse(course)).not.toThrow()
    })

    it('names only endings that exist for its practice', () => {
      const unknown = course.chapters.flatMap(({ practice }) =>
        practice && !endingById(practice) ? [practice] : [],
      )
      expect(unknown).toEqual([])
    })

    it('has unique chapter ids', () => {
      const ids = course.chapters.map((chapter) => chapter.id)
      expect(new Set(ids).size).toBe(ids.length)
    })
  })
}

describe('findCourse', () => {
  it('finds every published course by its id', () => {
    for (const course of COURSES) expect(findCourse(course.id)).toBe(course)
  })

  it('finds nothing for an unknown id', () => {
    expect(findCourse('nope')).toBeUndefined()
  })
})

it('gives every course a unique id', () => {
  const ids = COURSES.map((course) => course.id)
  expect(new Set(ids).size).toBe(ids.length)
})
