import { describe, expect, it } from 'vitest'
import { seededRng } from '@/lib/random'
import type { Course, CourseChapter } from './course'
import { compileCourse } from './repertoire'
import {
  firstSentence,
  judgeRepertoireMove,
  repertoireHintSquares,
  repertoireRemark,
  repertoireTest,
  repertoireTestPool,
  type RepertoireExercise,
} from './repertoireTest'

const chapter = (id: string, pgn: string): CourseChapter => ({ id, title: id, summary: '', pgn })

const COURSE: Course = {
  id: 'test',
  title: 'Test',
  side: 'white',
  category: 'openings',
  kind: 'repertoire',
  level: { min: 400, max: 3000 },
  tagline: '',
  description: '',
  chapters: [
    chapter(
      'gambit',
      '1. e4 e5 2. Nc3 Nf6 3. f4 d5 4. fxe5 {Take the pawn. It chases my knight.} Nxe4 5. Nf3 {Develop.} Be7 6. d4',
    ),
    chapter('sicilian', '1. e4 c5 2. Nc3 Nc6 3. f4 g6 4. Nf3 Bg7 5. Bb5 {Pin the knight.} Nd4 6. O-O'),
    chapter('other', '1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5 4. d4 Nf6 5. Nf3 Bf5 6. Bd2'),
  ],
}

const repertoire = compileCourse(COURSE)

describe('repertoireTestPool', () => {
  it('asks the player’s moves from the fourth on, in the named chapters only', () => {
    const pool = repertoireTestPool(repertoire, ['gambit', 'sicilian'])
    expect(pool.map((exercise) => `${exercise.chapterId}:${exercise.move}`)).toEqual([
      'gambit:f4e5',
      'gambit:g1f3',
      'gambit:d2d4',
      'sicilian:g1f3',
      'sicilian:f1b5',
      'sicilian:e1g1',
    ])
    expect(pool[0]).toMatchObject({ lastMove: 'd7d5', comment: 'Take the pawn. It chases my knight.' })
  })
})

describe('repertoireTest', () => {
  const pool = repertoireTestPool(repertoire, ['gambit', 'sicilian', 'other'])

  it('spreads the positions over the chapters', () => {
    const test = repertoireTest(pool, 3, seededRng(1))
    expect(new Set(test.map((exercise) => exercise.chapterId)).size).toBe(3)
  })

  it('never repeats a position and stops when the pool runs out', () => {
    const test = repertoireTest(pool, 50, seededRng(2))
    expect(test).toHaveLength(pool.length)
    expect(new Set(test.map((exercise) => exercise.id)).size).toBe(pool.length)
  })
})

describe('judging and words', () => {
  const exercise: RepertoireExercise = {
    id: 'x',
    fen: 'rnbqkb1r/ppp2ppp/5n2/3pp3/4PP2/2N5/PPPP2PP/R1BQKBNR w KQkq - 0 4',
    move: 'f4e5',
    chapterId: 'gambit',
    comment: 'Take the pawn. It chases my knight.',
  }

  it('takes only the course’s move', () => {
    expect(judgeRepertoireMove(exercise, 'f4e5').kind).toBe('right')
    expect(judgeRepertoireMove(exercise, 'e4d5').kind).toBe('miss')
    expect(repertoireHintSquares(exercise)).toEqual(['f4'])
  })

  it('says why, in a sentence', () => {
    expect(firstSentence('Take the pawn.  It chases\nmy knight.')).toBe('Take the pawn.')
    expect(firstSentence('No full stop')).toBe('No full stop')
    expect(
      repertoireRemark({ exercise, verdict: { kind: 'right' }, played: 'fxe5', shown: null, helped: false }),
    ).toBe('Right: fxe5. Take the pawn.')
    expect(
      repertoireRemark({ exercise, verdict: { kind: 'miss' }, played: 'exd5', shown: 'fxe5', helped: false }),
    ).toBe('Not exd5. Our move here is fxe5. Take the pawn.')
  })
})
