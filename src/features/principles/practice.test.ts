import { describe, expect, it } from 'vitest'
import { COURSES, findCourse } from '@/features/openings/courses'
import { repertoireFor } from '@/features/openings/repertoire'
import { PRINCIPLE_IDS, type PrincipleId } from './catalogue'
import { listForRating, practiceLists, ruleExample, rulesOf, ruleToContinue } from './practice'

const lists = practiceLists(COURSES)
const ids = lists.flatMap((list) => rulesOf(list).map(({ principle }) => principle.id))

const example = (id: PrincipleId) => {
  const rule = lists.flatMap(rulesOf).find(({ principle }) => principle.id === id)
  const course = rule && findCourse(rule.courseId)
  const chapter =
    course && repertoireFor(course).chapters.find((entry) => entry.chapter.id === rule.chapterId)
  return rule && chapter && ruleExample(chapter, rule)
}

describe('practiceLists', () => {
  it('lists every rule once, under the course that teaches it', () => {
    expect(lists.map(({ id }) => id)).toEqual(['foundation', 'advanced'])
    expect(ids.toSorted()).toEqual(PRINCIPLE_IDS.toSorted())
  })

  it('leaves out chapters still to be written', () => {
    const course = findCourse('opening-principles')
    if (!course) throw new Error('no course')
    const planned = course.chapters.map(({ id, title, summary, principles }) => ({
      id,
      title,
      summary,
      principles,
    }))
    expect(practiceLists([{ ...course, chapters: planned }])).toEqual([])
  })
})

describe('listForRating', () => {
  it.each([
    [null, 'foundation'],
    [500, 'foundation'],
    [1500, 'advanced'],
    [2400, 'advanced'],
  ])('opens for %s on %s', (rating, id) => {
    expect(listForRating(lists, rating)?.id).toBe(id)
  })
})

describe('ruleToContinue', () => {
  const [foundation] = lists
  it('is the first rule not yet played out, then the first again', () => {
    if (!foundation) throw new Error('no lists')
    const solved = new Set<PrincipleId>(['centre-pawn', 'aim-centre'])
    expect(ruleToContinue(foundation, (rule) => solved.has(rule))?.principle.id).toBe('develop')
    expect(ruleToContinue(foundation, () => true)?.principle.id).toBe('centre-pawn')
  })
})

describe('ruleExample', () => {
  it('shows the rule being followed', () => {
    expect(example('castle')?.san).toMatch(/^O-O/)
    expect(example('centre-pawn')?.uci.to).toMatch(/^[de][45]$/)
  })

  it('finds a position for every rule', () => {
    expect(ids.filter((id) => !example(id))).toEqual([])
  })
})
