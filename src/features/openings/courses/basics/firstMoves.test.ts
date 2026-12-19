import { describe, expect, it } from 'vitest'
import { BASICS_SETS } from '@/features/basics/sets'
import { buildLesson } from '../../lesson'
import { compileCourse } from '../../repertoire'
import { firstMoves } from '.'

describe('First Moves', () => {
  const compiled = compileCourse(firstMoves)

  it('practises every chapter with a set that exists, and every set in some chapter', () => {
    const named = firstMoves.chapters.flatMap((chapter) => chapter.basics?.exercises ?? [])
    expect(named.filter((set) => !BASICS_SETS[set])).toEqual([])
    expect(Object.keys(BASICS_SETS).filter((set) => !named.includes(set))).toEqual([])
  })

  it('tests only sets that exist, from chapters before the test', () => {
    const misplaced = firstMoves.chapters.flatMap((chapter, index) => {
      const earlier = new Set(firstMoves.chapters.slice(0, index).map(({ id }) => id))
      return (chapter.test?.basics ?? [])
        .filter((set) => !BASICS_SETS[set] || !earlier.has(set))
        .map((set) => `${chapter.id} tests ${set}`)
    })
    expect(misplaced).toEqual([])
  })

  it('has a lesson for every chapter that is not a test', () => {
    const untaught = firstMoves.chapters.filter((chapter) => !chapter.test && !chapter.pgn)
    expect(untaught).toEqual([])
  })

  it('asks the player to move in every lesson but the demo', () => {
    const silent = compiled.chapters.filter(
      (chapter) =>
        !chapter.chapter.demo &&
        !buildLesson(chapter).segments.some(({ beats }) => beats.some((beat) => beat.kind === 'play')),
    )
    expect(silent.map(({ chapter }) => chapter.id)).toEqual([])
  })
})
