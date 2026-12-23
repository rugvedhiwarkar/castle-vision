import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COURSES } from '@/features/openings/courses'
import { PUBLIC_PAGES, titleAt } from './pageMeta'

describe('the public pages', () => {
  it('have their own address, title and description, short enough for a search result, and a picture', () => {
    for (const part of ['path', 'title', 'description'] as const)
      expect(new Set(PUBLIC_PAGES.map((page) => page[part])).size).toBe(PUBLIC_PAGES.length)
    for (const { description, picture } of PUBLIC_PAGES) {
      expect(description.length).toBeLessThanOrEqual(160)
      expect(existsSync(`public/previews/${picture}.png`)).toBe(true)
    }
  })

  it('include every course with lessons, under its own name', () => {
    for (const course of COURSES.filter(({ chapters }) => chapters.some(({ pgn }) => pgn !== undefined))) {
      const page = PUBLIC_PAGES.find(({ path }) => path === `/courses/${course.id}`)
      expect(page?.title).toContain(course.title)
    }
  })
})

describe('titleAt', () => {
  it('names a page, or the course a lesson belongs to, and the site alone elsewhere', () => {
    expect(titleAt('/puzzles/storm')).toBe('Puzzle Storm · Castle Vision')
    expect(titleAt('/courses/vienna/learn/gambit-d5')).toBe('The Vienna Game · Castle Vision')
    expect(titleAt('/courses/')).toBe('Free Chess Courses · Castle Vision')
    expect(titleAt('/about')).toBe('About Castle Vision')
    expect(titleAt('/')).toBe('Castle Vision')
    expect(titleAt('/plan')).toBe('Castle Vision')
  })
})
