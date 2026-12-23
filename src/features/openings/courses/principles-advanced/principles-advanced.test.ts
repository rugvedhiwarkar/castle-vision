import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PRINCIPLES, principleById } from '@/features/principles/catalogue'
import { chapterExercises, decodeExercises, testExercises } from '@/features/principles/exercises'
import { exerciseTolerance, hasRightMove } from '@/features/principles/judge'
import { openingStartPosition } from '@/features/principles/openingStart'
import { legalMoveCount } from '@/lib/chess/position'
import { seededRng } from '@/lib/random'
import { repertoireFor } from '../../repertoire'
import { openingPrinciplesAdvanced } from '.'

const POOL = decodeExercises(
  JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../../../public/data/opening-principles/exercises.v1.json'),
      'utf8',
    ),
  ),
)

const COMPILED = repertoireFor(openingPrinciplesAdvanced)

/** Whether a chapter's lesson asks for a guess, or holds a quiz. */
const asks = (id: string, what: 'guess' | 'quiz') =>
  COMPILED.chapters
    .find(({ chapter }) => chapter.id === id)
    ?.lines.some((line) => line.moves.some((move) => (what === 'guess' ? move.guess : move.quiz) !== null))

describe('Opening Principles: Advanced', () => {
  const course = openingPrinciplesAdvanced
  const practised = course.chapters.filter((chapter) => chapter.principles)
  const compiled = COMPILED

  it('compiles every chapter', () => {
    expect(compiled.chapters.map(({ chapter }) => chapter.id)).toEqual(
      course.chapters.filter((chapter) => chapter.pgn).map((chapter) => chapter.id),
    )
  })

  it(
    'gives every practice chapter 8 to 12 exercises, each with a right answer within a third of a pawn',
    // Every legal move of every exercise is checked: slow when the whole suite runs at once.
    { timeout: 60_000 },
    () => {
      for (const chapter of practised) {
        const exercises = chapterExercises(POOL, chapter.principles?.exercises ?? '')
        expect({ chapter: chapter.id, count: exercises.length >= 8 && exercises.length <= 12 }).toEqual({
          chapter: chapter.id,
          count: true,
        })
        for (const exercise of exercises) {
          expect(exerciseTolerance(exercise)).toBe(33)
          expect(Object.keys(exercise.scores)).toHaveLength(legalMoveCount(exercise.fen))
          expect({ id: exercise.id, fair: hasRightMove(exercise) }).toEqual({ id: exercise.id, fair: true })
        }
      }
    },
  )

  it('teaches rules 15 to 30, each from its own chapter', () => {
    const taught = new Set(practised.flatMap((chapter) => chapter.principles?.rules ?? []))
    const advanced = PRINCIPLES.filter((principle) => principle.course === 'advanced')
    expect(taught).toEqual(new Set(advanced.map((principle) => principle.id)))
    for (const principle of advanced)
      expect(course.chapters.some((chapter) => chapter.id === principle.chapter)).toBe(true)
  })

  it('starts every play-out from a legal named opening, to move 15', () => {
    for (const chapter of practised) {
      const opening = chapter.principles?.opening ?? {
        name: chapter.id,
        moves: ['none'],
        untilMove: 15,
        goal: '',
      }
      expect(openingStartPosition(opening).playerMoves).toBeGreaterThan(0)
    }
  })

  it('has a summary for every lesson and a guess or a quiz in the lessons that need them', () => {
    expect(practised.filter((chapter) => !chapter.recap).map((chapter) => chapter.id)).toEqual([])
    // The structure quiz belongs to Parts 2 and 4 (docs/plans/opening-principles-advanced-course.md).
    for (const id of [
      'pawn-centres',
      'centre-types',
      'bishops-outposts',
      'structure',
      'open-games',
      'semi-open',
    ])
      expect({ id, quiz: asks(id, 'quiz') }).toEqual({ id, quiz: true })
    for (const id of ['tempi', 'pawn-centres', 'fianchetto', 'bishops-outposts', 'closed-games'])
      expect({ id, guess: asks(id, 'guess') }).toEqual({ id, guess: true })
  })

  it('fills every test with distinct positions from its rules', () => {
    for (const chapter of course.chapters) {
      if (!chapter.test?.rules) continue
      const queue = testExercises(seededRng(7), POOL, chapter.test.rules, chapter.test.positions)
      expect(queue).toHaveLength(chapter.test.positions)
      expect(new Set(queue.map((exercise) => exercise.id)).size).toBe(queue.length)
      for (const exercise of queue)
        expect(principleById(exercise.principles[0] ?? 'castle').course).toBe('advanced')
    }
  })
})
