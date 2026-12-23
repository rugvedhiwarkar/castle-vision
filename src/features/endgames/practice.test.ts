import { describe, expect, it } from 'vitest'
import { findCourse } from '@/features/openings/courses'
import { repertoireFor } from '@/features/openings/repertoire'
import { ENDINGS } from './catalogue'
import { ENDING_GROUPS, endingExample, endingSide, endingToContinue } from './practice'

const listed = ENDING_GROUPS.flatMap(({ endings }) => endings)

describe('ENDING_GROUPS', () => {
  it('lists every ending once', () => {
    expect(listed.map(({ id }) => id).toSorted()).toEqual(ENDINGS.map(({ id }) => id).toSorted())
  })
})

describe('endingToContinue', () => {
  it('is the first ending not yet solved, then the first again', () => {
    expect(endingToContinue((id) => id === 'ladder')?.id).toBe('queen-mate')
    expect(endingToContinue(() => true)?.id).toBe('ladder')
  })
})

describe('endingSide', () => {
  it.each([
    ['queen-mate', 'white'],
    ['opposition', 'black'],
    ['philidor', 'black'],
  ])('plays %s as %s', (id, side) => {
    expect(listed.filter((ending) => ending.id === id).map(endingSide)).toEqual([side])
  })
})

describe('endingExample', () => {
  it('has a position for every ending', () => {
    const course = findCourse('endgame-fundamentals')
    if (!course) throw new Error('no course')
    const { chapters } = repertoireFor(course)
    expect(listed.filter((ending) => !endingExample(ending, course, chapters))).toEqual([])
    const traps = listed.find(({ id }) => id === 'stalemate-traps')
    expect(traps && endingExample(traps, course, chapters)).toMatch(/Q.* w/)
  })
})
