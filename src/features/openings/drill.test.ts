import { describe, expect, it } from 'vitest'
import { seededRng } from '@/lib/random'
import { parseUci } from '@/lib/chess/uci'
import type { Course } from './course'
import {
  assess,
  currentGrade,
  drillBoard,
  drillReducer,
  dueItems,
  initialDrillState,
  practiceItems,
  summarise,
  type DrillAction,
  type DrillItem,
  type DrillState,
} from './drill'
import type { MemoryBook } from './progress'
import { repertoireFor } from './repertoire'
import { EASY_MS, review } from './srs'

const course = (id: string, side: Course['side'], pgn: string): Course => ({
  id,
  title: id,
  side,
  category: 'openings',
  kind: 'repertoire',
  level: { min: 400, max: 3000 },
  tagline: '',
  description: '',
  chapters: [{ id: `${id}-1`, title: '', summary: '', pgn }],
})

const WHITE = course('white', 'white', '1. e4 e5 2. Nc3 Nf6 3. f4')
const BLACK = course('black', 'black', '1. e4 c6 2. d4 d5')
const NOW = Date.UTC(2026, 0, 10, 12)
const HOUR = 3_600_000

const answer = (uci: string, ms = 1_000): DrillAction => ({ type: 'answer', move: parseUci(uci), ms })
const learntAt = (at: number) => review(undefined, 'good', at)
const cardsOf = (c: Course) => repertoireFor(c).cards

describe('dueItems', () => {
  const [e4, nc3, f4] = cardsOf(WHITE)
  const [c6] = cardsOf(BLACK)
  const memory: MemoryBook = {
    [e4?.id ?? '']: learntAt(NOW - 3 * HOUR),
    [nc3?.id ?? '']: learntAt(NOW - 5 * HOUR),
    [f4?.id ?? '']: { ...learntAt(NOW - HOUR), dueAt: NOW + HOUR },
    [c6?.id ?? '']: learntAt(NOW - 4 * HOUR),
  }

  it('collects due cards from every course, most overdue first', () => {
    const items = dueItems([WHITE, BLACK], memory, NOW)
    expect(items.map((item) => item.card.san)).toEqual(['Nc3', 'c6', 'e4'])
    expect(items.map((item) => item.side)).toEqual(['white', 'black', 'white'])
  })

  it('leaves out cards not yet learnt or not yet due', () => {
    expect(dueItems([WHITE], {}, NOW)).toEqual([])
    expect(dueItems([WHITE], memory, NOW - 4 * HOUR).map((item) => item.card.san)).toEqual(['Nc3'])
  })

  it('reviews only a lesson’s questions, each from the side its chapter takes', () => {
    const lessons: Course = {
      ...course('lessons', 'white', '1. e4 e5 2. Nf3 {[%ask Attack the pawn?]} Nc6'),
      kind: 'lessons',
    }
    const learnt: MemoryBook = Object.fromEntries(
      cardsOf(lessons).map((card) => [card.id, learntAt(NOW - 3 * HOUR)]),
    )
    const items = dueItems([lessons], learnt, NOW)
    expect(items.map((item) => [item.card.san, item.side])).toEqual([['Nf3', 'white']])
    expect(practiceItems(lessons, learnt, seededRng(1), 5).map((item) => item.card.san)).toEqual(['Nf3'])
  })
})

describe('practiceItems', () => {
  it('draws learnt cards at random, up to a limit', () => {
    const cards = cardsOf(WHITE)
    const memory: MemoryBook = Object.fromEntries(cards.map((card) => [card.id, learntAt(NOW)]))
    const items = practiceItems(WHITE, memory, seededRng(3), 2)
    expect(items).toHaveLength(2)
    expect(new Set(items.map((item) => item.card.id)).size).toBe(2)
    expect(practiceItems(WHITE, {}, seededRng(3), 5)).toEqual([])
  })
})

describe('drillReducer', () => {
  const items: DrillItem[] = cardsOf(WHITE).map((card) => ({ card, side: 'white', courseTitle: 'W' }))
  const run = (actions: DrillAction[], from: DrillState = initialDrillState(items)) =>
    actions.reduce((state, action) => drillReducer(items, state, action), from)

  it('grades a quick correct answer as easy and a slow one as good', () => {
    expect(run([answer('e2e4')])).toMatchObject({ phase: 'answered', results: [{ grade: 'easy' }] })
    expect(run([answer('e2e4', EASY_MS + 1)]).results).toEqual([{ cardId: items[0]?.card.id, grade: 'good' }])
  })

  it('grades a hinted answer as hard', () => {
    expect(run([{ type: 'hint' }, answer('e2e4')]).results[0]?.grade).toBe('hard')
  })

  it('shows the move after a wrong answer and records only the first answer', () => {
    const wrong = run([answer('d2d4')])
    expect(wrong).toMatchObject({ phase: 'reveal', results: [{ grade: 'again' }] })
    expect(drillBoard(items, wrong)?.shapes).toEqual([{ orig: 'e2', dest: 'e4', brush: 'green' }])
    expect(run([answer('d2d4')], wrong)).toEqual(wrong)
    const fixed = run([answer('e2e4')], wrong)
    expect(fixed).toMatchObject({ phase: 'answered', results: [{ grade: 'again' }] })
    expect(currentGrade(items, fixed)).toBe('again')
  })

  it('moves through the cards and finishes', () => {
    const second = run([answer('e2e4'), { type: 'next' }])
    expect(second).toMatchObject({ index: 1, phase: 'ask', hinted: false })
    // Next is ignored until the card is answered.
    expect(run([{ type: 'next' }], second)).toEqual(second)
    const done = run([answer('b1c3'), { type: 'next' }, answer('f2f4'), { type: 'next' }], second)
    expect(done.phase).toBe('done')
    expect(assess(items, done, parseUci('e2e4'), 0)).toBeNull()
  })

  it('starts finished when there is nothing to drill', () => {
    expect(initialDrillState([]).phase).toBe('done')
  })
})

describe('drillBoard', () => {
  const items: DrillItem[] = cardsOf(WHITE).map((card) => ({ card, side: 'white', courseTitle: 'W' }))

  it('shows the position with the opponent’s last move, then the answer', () => {
    const second = { ...initialDrillState(items), index: 1 }
    expect(drillBoard(items, second)).toMatchObject({
      fen: items[1]?.card.fen,
      lastMove: { from: 'e7', to: 'e5' },
    })
    expect(drillBoard(items, { ...second, hinted: true })?.shapes).toEqual([{ orig: 'b1', brush: 'green' }])
    expect(drillBoard(items, { ...second, phase: 'answered' })).toMatchObject({
      fen: items[1]?.card.fenAfter,
      lastMove: { from: 'b1', to: 'c3' },
    })
  })
})

describe('summarise', () => {
  it('counts first-attempt successes and grades', () => {
    expect(
      summarise([
        { cardId: 'a', grade: 'easy' },
        { cardId: 'b', grade: 'again' },
        { cardId: 'c', grade: 'good' },
      ]),
    ).toEqual({ total: 3, correct: 2, byGrade: { again: 1, hard: 0, good: 1, easy: 1 } })
  })
})
