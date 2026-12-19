import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { principleById, PRINCIPLES } from '@/features/principles/catalogue'
import { chapterExercises, decodeExercises, testExercises } from '@/features/principles/exercises'
import { hasRightMove } from '@/features/principles/judge'
import { legalMoveCount } from '@/lib/chess/position'
import { seededRng } from '@/lib/random'
import { openingPrinciples } from '.'

const POOL = decodeExercises(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../../public/data/opening-principles/exercises.v1.json'),
      'utf8',
    ),
  ),
)

describe('Opening Principles: Foundation', () => {
  const practised = openingPrinciples.chapters.filter((chapter) => chapter.principles)

  it('gives every practice chapter 8 to 12 exercises, easy to hard, as the plan asks', () => {
    for (const chapter of practised) {
      const count = chapterExercises(POOL, chapter.principles?.exercises ?? '').length
      expect({ chapter: chapter.id, enough: count >= 8 && count <= 12 }).toEqual({
        chapter: chapter.id,
        enough: true,
      })
    }
  })

  it('scores every legal move of every exercise, and each has a move that follows its rule', () => {
    // The pool also holds Opening Principles: Advanced's exercises, which its own test checks.
    const foundation = POOL.exercises.filter(
      (exercise) => principleById(exercise.principles[0] ?? 'castle').course === 'foundation',
    )
    for (const exercise of foundation) {
      expect(Object.keys(exercise.scores)).toHaveLength(legalMoveCount(exercise.fen))
      expect({ id: exercise.id, fair: hasRightMove(exercise) }).toEqual({ id: exercise.id, fair: true })
    }
  })

  it('teaches every rule of its part of the list, rules 1 to 14', () => {
    const taught = practised.flatMap((chapter) => chapter.principles?.rules ?? [])
    const foundation = PRINCIPLES.filter((principle) => principle.course === 'foundation')
    expect(new Set(taught)).toEqual(new Set(foundation.map((principle) => principle.id)))
  })

  it('has a summary for every lesson that teaches a rule', () => {
    expect(practised.filter((chapter) => !chapter.recap).map((chapter) => chapter.id)).toEqual([])
  })

  it('fills every test with distinct positions from its rules', () => {
    for (const chapter of openingPrinciples.chapters) {
      if (!chapter.test?.rules) continue
      const queue = testExercises(seededRng(7), POOL, chapter.test.rules, chapter.test.positions)
      expect(queue).toHaveLength(chapter.test.positions)
      expect(new Set(queue.map((exercise) => exercise.id)).size).toBe(queue.length)
    }
  })
})
