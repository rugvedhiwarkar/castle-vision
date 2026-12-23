import { describe, expect, it } from 'vitest'
import { COURSES } from '@/features/openings/courses'
import { LINK_SOURCES } from '@/features/usage/source'
import { COURSE_NAMES, deviceOf, linkName, nameOf, placeOf } from './labels'

describe('the Stats page’s names', () => {
  it('name every course as the course does', () => {
    for (const course of COURSES) expect(COURSE_NAMES[course.id]).toBe(course.title)
  })

  it('name every link’s source, clubs and creators included', () => {
    for (const source of LINK_SOURCES) expect(linkName(source)).not.toBe(source)
    expect(linkName('club-pune')).toBe('Club: pune')
    expect(linkName('creator-asha')).toBe('Creator: asha')
  })

  it('name details, and show the unknown as they are', () => {
    expect(nameOf('device', deviceOf('tab-phone'))).toBe('Phone')
    expect(nameOf('place', placeOf('app-computer'))).toBe('Installed app')
    expect(nameOf('level', 'none')).toBe('Skipped')
    expect(nameOf('course', 'a-new-course')).toBe('a-new-course')
    expect(nameOf('opponent', '')).toBe('–')
  })
})
