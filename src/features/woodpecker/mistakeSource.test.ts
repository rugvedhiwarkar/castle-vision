import { describe, expect, it } from 'vitest'
import type { Puzzle } from '@/features/tactics/puzzle'
import { mistakeIdsByCategory, mistakePuzzleRefs, ratingSpan, selectMistakeIds } from './mistakeSource'

const puzzle = (id: string, rating: number): Puzzle => ({ id, fen: '', moves: [], rating, themes: ['fork'] })

describe('mistakePuzzleRefs', () => {
  it('keeps each findable puzzle once', () => {
    const known = new Map([
      ['a', puzzle('a', 900)],
      ['game:g:5', puzzle('game:g:5', 1200)],
    ])
    const lookup = { get: (id: string) => known.get(id), has: (id: string) => known.has(id) }
    expect(mistakePuzzleRefs(['a', 'gone', 'a', 'game:g:5'], lookup)).toEqual([
      { id: 'a', rating: 900, themes: ['fork'] },
      { id: 'game:g:5', rating: 1200, themes: ['fork'] },
    ])
  })
})

describe('ratingSpan', () => {
  it('spans the lowest to highest rating', () => {
    expect(
      ratingSpan([
        { id: 'a', rating: 900, themes: [] },
        { id: 'b', rating: 1300, themes: [] },
      ]),
    ).toEqual([900, 1300])
    expect(ratingSpan([])).toEqual([0, 0])
  })
})

describe('mistake categories', () => {
  const byCategory = mistakeIdsByCategory({
    misses: [
      { puzzleId: 'a', source: 'puzzles' },
      { puzzleId: 'b', source: 'storm' },
      { puzzleId: 'a', source: 'storm' },
      { puzzleId: 'game:g:3', source: 'games' },
    ],
    ownPuzzles: [
      { id: 'game:g:3', kind: 'mistake' },
      { id: 'game:g:8', kind: 'missed-win' },
    ],
  })

  it('splits missed puzzles, missed wins and blunders from games', () => {
    expect(byCategory).toEqual({
      'missed-puzzles': ['a', 'b'],
      'missed-wins': ['game:g:8'],
      'game-blunders': ['game:g:3'],
    })
  })

  it('takes one category or several, each puzzle once', () => {
    expect(selectMistakeIds(byCategory, ['missed-wins'])).toEqual(['game:g:8'])
    expect(selectMistakeIds(byCategory, ['game-blunders', 'missed-puzzles'])).toEqual(['a', 'b', 'game:g:3'])
    expect(selectMistakeIds(byCategory, [])).toEqual([])
  })
})
