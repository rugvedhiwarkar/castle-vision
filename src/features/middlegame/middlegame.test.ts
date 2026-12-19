import { describe, expect, it } from 'vitest'
import { readNewSetPrefill, newSetPath } from '@/features/woodpecker/paths'
import type { Puzzle } from '@/features/tactics/puzzle'
import { isPartWritten } from '@/features/openings/course'
import { seededRng } from '@/lib/random'
import { decodeIdeaExercises, judgeIdea, rightIdeaMoves, type IdeaExercise } from './exercises'
import { addSeen, afterSession } from './persistence'
import { positionPlayoutPath } from './paths'
import { chapterPuzzles, decodePuzzleSets, reservePuzzles, type PuzzleSets } from './puzzleSets'
import { reviewItemFor, reviewQueue } from './review'
import { ideaRemark } from './words'

const NOW = 1_800_000_000_000

/** White wins the loose knight on d5; Kg2 is a quiet alternative, a2a3 a poor one. */
const exercise = (overrides: Partial<IdeaExercise> = {}): IdeaExercise => ({
  id: 'x',
  set: 'scan',
  fen: '6k1/8/8/3n4/8/8/P7/3R2K1 w - - 0 1',
  idea: 'forcing',
  card: 'scan',
  scores: { d1d5: 500, g1g2: 470, a2a3: 0 },
  source: { kind: 'set-up' },
  ...overrides,
})

const puzzle = (id: string, rating = 1000): Puzzle => ({
  id,
  fen: '6k1/8/8/8/8/8/8/6K1 w - - 0 1',
  moves: ['g1g2', 'g8g7'],
  rating,
  themes: [],
})

describe('judging an idea exercise', () => {
  it('calls a sound move on the idea right', () => {
    expect(judgeIdea(exercise(), 'd1d5').kind).toBe('right')
  })

  it('calls a sound move off the idea playable', () => {
    expect(judgeIdea(exercise(), 'g1g2').kind).toBe('playable')
  })

  it('calls a costly move a miss', () => {
    expect(judgeIdea(exercise(), 'a2a3')).toMatchObject({ kind: 'miss', loss: 500 })
  })

  it('accepts every sound move when the idea is simply to be safe', () => {
    const safe = exercise({ idea: 'safe' })
    expect(judgeIdea(safe, 'g1g2').kind).toBe('right')
    expect(rightIdeaMoves(safe)).toEqual(['d1d5', 'g1g2'])
  })

  it('decodes the pool file and rejects an unknown idea', () => {
    const file = { version: 1, engine: 'e', exercises: [exercise()] }
    expect(decodeIdeaExercises(file).exercises).toHaveLength(1)
    expect(() => decodeIdeaExercises({ ...file, exercises: [{ ...exercise(), idea: 'magic' }] })).toThrow(
      'idea',
    )
  })
})

describe('the coach on an answer', () => {
  it('names a trap the player walked into, and what answers it', () => {
    const trapped = exercise({
      idea: 'safe',
      fen: '6k1/8/8/8/8/8/P7/3R2K1 w - - 0 1',
      scores: { a2a3: -400, g1g2: 0 },
      trap: { move: 'a2a3', reply: 'g8g7' },
    })
    const remark = ideaRemark({
      exercise: trapped,
      verdict: { kind: 'miss', loss: 400 },
      played: 'a3',
      shown: 'Kg2',
      helped: false,
    })
    expect(remark).toContain('I answer king to g7')
    expect(remark).toContain('The safe move was king to g2')
  })

  it('says a forced mate slipped away rather than that the player gets mated', () => {
    const remark = ideaRemark({
      exercise: exercise({ scores: { d1d5: 9_998, g1g2: 300, a2a3: 0 } }),
      verdict: { kind: 'miss', loss: 9_698 },
      played: 'Kg2',
      shown: 'Rxd5',
      helped: false,
    })
    expect(remark).toContain('forced mate slip')
    expect(remark).not.toContain('lets me')
  })
})

describe('puzzle sets', () => {
  const set = Array.from({ length: 50 }, (_, index) => puzzle(`p${index}`, 800 + index))

  it('spreads a chapter from the easiest puzzle to the hardest', () => {
    const chosen = chapterPuzzles(set, 20)
    expect(chosen).toHaveLength(20)
    expect(chosen[0]?.id).toBe('p0')
    expect(chosen.at(-1)?.id).toBe('p49')
    expect(new Set(chosen.map(({ id }) => id)).size).toBe(20)
  })

  it('keeps the other puzzles for reviews', () => {
    const chapter = new Set(chapterPuzzles(set, 20).map(({ id }) => id))
    const reserve = reservePuzzles(set, 20)
    expect(reserve).toHaveLength(30)
    expect(reserve.some(({ id }) => chapter.has(id))).toBe(false)
  })

  it('reads the file format', () => {
    const sets = decodePuzzleSets({
      version: 1,
      source: 's',
      sets: [{ motif: 'fork', puzzles: [['a', 'fen', 'e2e4 e7e5', 900, 'fork short']] }],
    })
    expect(sets.get('fork')?.[0]).toMatchObject({ moves: ['e2e4', 'e7e5'], themes: ['fork', 'short'] })
  })
})

describe('the motif review', () => {
  const set = Array.from({ length: 25 }, (_, index) => puzzle(`p${index}`, 800 + index))
  const sets: PuzzleSets = new Map([['fork', set]])
  const pool = { engine: 'e', exercises: [exercise({ id: 'a' }), exercise({ id: 'b' })] }

  it('draws a motif card from the puzzles its chapter does not use', () => {
    const chapter = new Set(chapterPuzzles(set).map(({ id }) => id))
    const item = reviewItemFor('fork', sets, pool, new Set(), seededRng(1))
    expect(item?.kind).toBe('puzzle')
    expect(item?.kind === 'puzzle' && chapter.has(item.puzzle.id)).toBe(false)
  })

  it('prefers a position the player has not met', () => {
    const item = reviewItemFor('scan', sets, pool, new Set(['a']), seededRng(1))
    expect(item?.kind === 'exercise' && item.exercise.id).toBe('b')
  })

  it('still reviews when every position has been met', () => {
    expect(reviewItemFor('scan', sets, pool, new Set(['a', 'b']), seededRng(1))).not.toBeNull()
  })

  it('gives one item per card it can serve', () => {
    const queue = reviewQueue(['fork', 'scan', 'pin'], sets, pool, new Set(), seededRng(2))
    expect(queue.map(({ card }) => card).toSorted()).toEqual(['fork', 'scan'])
  })
})

describe('what the course stores', () => {
  it('lapses each missed card once', () => {
    const cards = afterSession({}, ['fork', 'fork', 'scan'], NOW)
    expect(Object.keys(cards).toSorted()).toEqual(['fork', 'scan'])
    expect(cards['fork']?.lapses).toBe(afterSession({}, ['fork'], NOW)['fork']?.lapses)
  })

  it('remembers seen positions without repeats, newest last', () => {
    expect(addSeen(['a', 'b'], ['a', 'c'])).toEqual(['b', 'a', 'c'])
  })
})

describe('links', () => {
  it('round-trips a Woodpecker set started from a course part', () => {
    const path = newSetPath({ name: 'Tactics', themes: ['fork', 'pin'], range: [800, 1400] })
    expect(readNewSetPrefill(new URL(path, 'https://x.test').searchParams)).toEqual({
      name: 'Tactics',
      themes: ['fork', 'pin'],
      range: [800, 1400],
    })
  })

  it('ignores an address without a usable range', () => {
    expect(readNewSetPrefill(new URLSearchParams('theme=fork'))).toBeNull()
    expect(readNewSetPrefill(new URLSearchParams('min=1400&max=800'))).toBeNull()
  })

  it('carries the position of a play-out in its address', () => {
    const fen = '6k1/8/8/8/8/8/8/6K1 w - - 0 1'
    const url = new URL(positionPlayoutPath({ fen, moves: 10 }), 'https://x.test')
    expect(url.searchParams.get('fen')).toBe(fen)
    expect(url.searchParams.get('moves')).toBe('10')
  })

  it('offers a part only when all its chapters are written', () => {
    const chapters = [
      { id: 'a', title: '', summary: '', pgn: '1. e4' },
      { id: 'b', title: '', summary: '' },
    ]
    expect(isPartWritten({ chapters }, { title: 'P', chapters: ['a'] })).toBe(true)
    expect(isPartWritten({ chapters }, { title: 'P', chapters: ['a', 'b'] })).toBe(false)
  })
})
