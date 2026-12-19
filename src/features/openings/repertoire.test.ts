import { describe, expect, it } from 'vitest'
import { INITIAL_FEN, positionKey } from '@/lib/chess/position'
import type { Course, CourseChapter } from './course'
import { compileCourse, CourseError } from './repertoire'

const course = (side: Course['side'], ...chapters: CourseChapter[]): Course => ({
  id: 'test',
  title: 'Test',
  side,
  category: 'openings',
  kind: 'repertoire',
  level: { min: 400, max: 3000 },
  tagline: '',
  description: '',
  chapters,
})

const chapter = (id: string, pgn?: string): CourseChapter => ({ id, title: id, summary: '', pgn })

describe('compileCourse', () => {
  it('turns every path through the chapter into a study line', () => {
    const { chapters } = compileCourse(
      course('white', chapter('vienna', '1. e4 e5 2. Nc3 Nf6 (2... Nc6 3. f4) (2... Bc5 3. Nf3) 3. f4')),
    )
    const lines = chapters[0]?.lines ?? []
    expect(lines.map((line) => line.id)).toEqual(['vienna/1', 'vienna/2', 'vienna/3'])
    expect(lines.map((line) => line.moves.map((move) => move.san).join(' '))).toEqual([
      'e4 e5 Nc3 Nf6 f4',
      'e4 e5 Nc3 Nc6 f4',
      'e4 e5 Nc3 Bc5 Nf3',
    ])
    expect(lines[0]?.moves.map((move) => move.byPlayer)).toEqual([true, false, true, false, true])
  })

  it('makes a card for each of the player’s moves, main line first', () => {
    const { cards } = compileCourse(
      course('white', chapter('vienna', '1. e4 e5 2. Nc3 Nf6 (2... Nc6 3. f4) 3. f4')),
    )
    expect(cards.map((card) => card.san)).toEqual(['e4', 'Nc3', 'f4', 'f4'])
    expect(cards[0]).toMatchObject({
      id: `${positionKey(INITIAL_FEN)}|e2e4`,
      fen: INITIAL_FEN,
      uci: { from: 'e2', to: 'e4' },
      chapterId: 'vienna',
      history: [],
    })
    expect(cards[1]?.history.map((move) => move.san)).toEqual(['e4', 'e5'])
    expect(cards[1]?.fenAfter).toBe(cards[2]?.history[2]?.fenAfter)
  })

  it('makes cards for Black’s moves in a Black course', () => {
    const { cards } = compileCourse(course('black', chapter('caro', '1. e4 c6 2. d4 (2. Nc3 d5) d5')))
    expect(cards.map((card) => card.san)).toEqual(['c6', 'd5', 'd5'])
  })

  it('merges transpositions into one card', () => {
    const { cards, chapters } = compileCourse(
      course('white', chapter('a', '1. Nf3 Nf6 2. g3 g6 3. Bg2'), chapter('b', '1. Nf3 g6 2. g3 Nf6 3. Bg2')),
    )
    expect(cards.map((card) => card.san)).toEqual(['Nf3', 'g3', 'Bg2', 'g3'])
    // Each chapter still lists the shared cards, so its own progress is complete.
    expect(chapters[1]?.cards.map((card) => card.san)).toEqual(['Nf3', 'g3', 'Bg2'])
  })

  it('keeps the comments, arrows and intros of each move', () => {
    const { chapters } = compileCourse(
      course('white', chapter('c', '1. e4!? {Centre. [%cal Ge4d5]} e5 ( {Or} 1... c5 )')),
    )
    const [main, sicilian] = chapters[0]?.lines ?? []
    expect(main?.moves[0]).toMatchObject({
      nags: [5],
      comment: 'Centre.',
      shapes: [{ orig: 'e4', dest: 'd5', brush: 'green' }],
    })
    expect(sicilian?.moves[1]).toMatchObject({ san: 'c5', intro: 'Or' })
  })

  it('finds the moves every line of the chapter shares', () => {
    const { chapters } = compileCourse(
      course('white', chapter('v', '1. e4 e5 2. Nc3 Nf6 3. f4 d5 (3... exf4 4. e5)')),
    )
    expect(chapters[0]?.trunk.map((move) => move.san)).toEqual(['e4', 'e5', 'Nc3', 'Nf6', 'f4'])
    const single = compileCourse(course('white', chapter('s', '1. e4 e5'))).chapters[0]
    expect(single?.trunk.map((move) => move.san)).toEqual(['e4', 'e5'])
  })

  it('keeps the chapter introduction', () => {
    const { chapters } = compileCourse(course('white', chapter('i', '{Welcome. [%csl Ge4]} 1. e4')))
    expect(chapters[0]).toMatchObject({ intro: 'Welcome.', introShapes: [{ orig: 'e4', brush: 'green' }] })
  })

  it('skips chapters that have not been written yet', () => {
    const { chapters } = compileCourse(course('white', chapter('done', '1. e4'), chapter('planned')))
    expect(chapters.map((compiled) => compiled.chapter.id)).toEqual(['done'])
  })

  it('starts from a FEN header when given', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const { cards } = compileCourse(course('white', chapter('fen', `[FEN "${fen}"]\n\n2. Nc3`)))
    expect(cards[0]).toMatchObject({ fen, san: 'Nc3' })
  })

  it('rejects illegal moves, naming where they occur', () => {
    expect(() => compileCourse(course('white', chapter('bad', '1. e4 e5 2. Nf6')))).toThrow(
      new CourseError('Chapter "bad": illegal move Nf6 after e4 e5'),
    )
  })

  it('rejects two different player moves in the same position', () => {
    expect(() =>
      compileCourse(course('white', chapter('one', '1. e4 e5 2. Nc3'), chapter('two', '1. e4 e5 2. Nf3'))),
    ).toThrow('Chapter "two" plays Nf3 where the course already plays Nc3 (e4 e5, Nc3)')
  })

  it("reads questions on the player's moves and rejects them on the opponent's", () => {
    const { chapters } = compileCourse(course('white', chapter('q', '1. e4 {[%ask Which pawn?] Centre.} e5')))
    expect(chapters[0]?.lines[0]?.moves[0]).toMatchObject({ question: 'Which pawn?', comment: 'Centre.' })
    expect(chapters[0]?.lines[0]?.moves[1]?.question).toBeNull()
    expect(() => compileCourse(course('white', chapter('bad', '1. e4 e5 {[%ask Why?]}')))).toThrow(
      "e5 is the opponent's move and cannot be a question",
    )
  })

  it('allows several opponent replies in the same position', () => {
    expect(() => compileCourse(course('white', chapter('one', '1. e4 e5 (1... c5) (1... e6)')))).not.toThrow()
  })
})

const lessons = (...chapters: CourseChapter[]): Course => ({
  ...course('white', ...chapters),
  kind: 'lessons',
})

describe('compileCourse for lesson courses', () => {
  /** After 1.e4 e5 2.Nf3 Nc6 3.Bc4: Black to move. */
  const ITALIAN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3'

  it('lets a chapter take the other side from its own position', () => {
    const { cards } = compileCourse(
      lessons({ ...chapter('black', `[FEN "${ITALIAN}"]\n\n3... Bc5 4. c3 Nf6`), side: 'black' }),
    )
    expect(cards.map((card) => [card.san, card.side])).toEqual([
      ['Bc5', 'black'],
      ['Nf6', 'black'],
    ])
  })

  it('reviews only the questions, the key ideas', () => {
    const { cards } = compileCourse(
      lessons(chapter('q', '1. e4 e5 2. Nf3 {[%ask Attack the pawn?] Develops.} Nc6')),
    )
    expect(cards.map((card) => [card.san, card.reviewed])).toEqual([
      ['e4', false],
      ['Nf3', true],
    ])
  })

  it('lets example games answer the same position differently', () => {
    expect(() =>
      compileCourse(lessons(chapter('one', '1. e4 e5 2. Nc3'), chapter('two', '1. e4 e5 2. Nf3'))),
    ).not.toThrow()
  })

  it('reviews every move of a repertoire', () => {
    const { cards } = compileCourse(course('white', chapter('all', '1. e4 e5 2. Nf3')))
    expect(cards.every((card) => card.reviewed && card.side === 'white')).toBe(true)
  })
})
