import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  chapterIdeaExercises,
  decodeIdeaExercises,
  exercisesInSet,
  rightIdeaMoves,
  testIdeaExercises,
} from '@/features/middlegame/exercises'
import { MOTIF_IDS } from '@/features/middlegame/motifs'
import { CHAPTER_PUZZLES, chapterPuzzles, decodePuzzleSets } from '@/features/middlegame/puzzleSets'
import { preparePuzzle } from '@/features/tactics/puzzle'
import { legalMoveCount } from '@/lib/chess/position'
import { seededRng } from '@/lib/random'
import { compileCourse } from '../../repertoire'
import { middlegameFoundation } from '.'

const data = (name: string): unknown =>
  JSON.parse(readFileSync(join(import.meta.dirname, '../../../../../public/data/middlegame', name), 'utf8'))

const POOL = decodeIdeaExercises(data('exercises.v1.json'))
const SETS = decodePuzzleSets(data('puzzles.v1.json'))

describe('Middlegame: Foundation', () => {
  const { chapters } = middlegameFoundation
  const written = chapters.filter((chapter) => chapter.pgn)

  it('lists every chapter of the plan: 25 lessons, an introduction, 5 real-game chapters and 6 tests', () => {
    expect(chapters).toHaveLength(37)
    expect(new Set(chapters.map(({ id }) => id)).size).toBe(37)
    expect(chapters.filter(({ id }) => id.startsWith('real-'))).toHaveLength(5)
    expect(chapters.filter(({ id }) => id.startsWith('test-'))).toHaveLength(6)
  })

  it('compiles its written lessons, each with questions for the player', () => {
    const compiled = compileCourse(middlegameFoundation)
    expect(compiled.chapters.map(({ chapter }) => chapter.id)).toEqual(written.map(({ id }) => id))
    for (const { cards } of compiled.chapters.filter(({ chapter }) => !chapter.demo))
      expect(cards.length).toBeGreaterThan(0)
  })

  it('gives every lesson a summary, and a rule with 8 to 12 exercises or a puzzle set', () => {
    for (const chapter of written.filter(({ id, demo }) => !id.startsWith('real-') && !demo)) {
      expect(chapter.recap).toBeDefined()
      if (chapter.middlegame?.puzzles) continue
      expect(chapter.middlegame?.rules?.length).toBeGreaterThan(0)
      const count = chapterIdeaExercises(POOL, chapter.middlegame?.exercises ?? []).length
      expect({ chapter: chapter.id, enough: count >= 8 && count <= 12 }).toEqual({
        chapter: chapter.id,
        enough: true,
      })
    }
  })

  it('fills every written test with distinct positions from all its sets', () => {
    for (const chapter of chapters) {
      const sets = chapter.test?.sets
      if (!sets) continue
      for (const set of sets) expect(exercisesInSet(POOL, set).length).toBeGreaterThan(0)
      const queue = testIdeaExercises(seededRng(3), POOL, sets, chapter.test?.positions ?? 0)
      expect(queue).toHaveLength(chapter.test?.positions ?? -1)
      expect(new Set(queue.map(({ id }) => id)).size).toBe(queue.length)
    }
  })

  it('scores every legal move of every exercise, and each has a right answer', { timeout: 60_000 }, () => {
    for (const exercise of POOL.exercises) {
      expect(Object.keys(exercise.scores)).toHaveLength(legalMoveCount(exercise.fen))
      expect({ id: exercise.id, fair: rightIdeaMoves(exercise).length > 0 }).toEqual({
        id: exercise.id,
        fair: true,
      })
    }
  })

  it('has a full, playable puzzle set for every motif', () => {
    for (const motif of MOTIF_IDS) {
      const set = SETS.get(motif) ?? []
      expect({ motif, enough: set.length >= CHAPTER_PUZZLES * 2 }).toEqual({ motif, enough: true })
      for (const puzzle of chapterPuzzles(set)) expect(() => preparePuzzle(puzzle)).not.toThrow()
    }
  })
})
