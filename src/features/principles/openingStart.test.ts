import { describe, expect, it } from 'vitest'
import type { Course } from '@/features/openings/course'
import { findOpeningStart, openingStartPosition } from './openingStart'

const ITALIAN = {
  name: 'Italian Game',
  moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6'],
  untilMove: 15,
  goal: 'Open the centre.',
}

const course = (chapters: Course['chapters']): Course => ({
  id: 'c',
  title: 'C',
  category: 'openings',
  kind: 'lessons',
  side: 'white',
  level: { min: 1200, max: 1800 },
  tagline: '',
  description: '',
  chapters,
})

describe('play-outs from a named opening', () => {
  it('plays the opening and counts the player’s moves to the set move', () => {
    const start = openingStartPosition(ITALIAN)
    expect(start.fen).toBe('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R w KQkq - 1 5')
    expect(start.lastMove).toEqual({ from: 'g8', to: 'f6' })
    expect(start.playerMoves).toBe(11)
  })

  it('starts from the first move when the opening has no moves', () => {
    expect(openingStartPosition({ ...ITALIAN, moves: [] }).playerMoves).toBe(15)
  })

  it('refuses an illegal opening', () => {
    expect(() => openingStartPosition({ ...ITALIAN, moves: ['e4', 'e4'] })).toThrow(RangeError)
  })

  it('finds the chapter’s opening, else the first chapter teaching the rule with one', () => {
    const courses = [
      course([
        {
          id: 'a',
          title: 'A',
          summary: '',
          principles: { rules: ['read-pawns'], exercises: 'a', opening: ITALIAN },
        },
        {
          id: 'b',
          title: 'B',
          summary: '',
          principles: { rules: ['read-pawns'], exercises: 'b', opening: { ...ITALIAN, name: 'Other' } },
        },
      ]),
    ]
    expect(findOpeningStart(courses, 'read-pawns', { courseId: 'c', chapterId: 'b' })?.name).toBe('Other')
    expect(findOpeningStart(courses, 'read-pawns')?.name).toBe('Italian Game')
    expect(findOpeningStart(courses, 'castle')).toBeNull()
  })
})
