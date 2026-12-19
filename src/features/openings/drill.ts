import type { PgnShape } from '@/lib/chess/pgn'
import { shuffle, type Rng } from '@/lib/random'
import type { Color } from '@/lib/chess/square'
import { sameMove, type UciMove } from '@/lib/chess/uci'
import type { Course } from './course'
import type { MemoryBook } from './progress'
import { repertoireFor, type Card } from './repertoire'
import { gradeAnswer, isDue, type Grade } from './srs'

/**
 * Drilling learnt moves: the position appears, the player plays the course move. The
 * first answer to each card is graded automatically (speed, hints, mistakes) and is
 * what the scheduler records; after a wrong answer the correct move is shown and must be
 * played before moving on, so the session never ends on a mistake.
 */

export interface DrillItem {
  card: Card
  /** Board orientation: the side that plays the card's move. */
  side: Color
  courseTitle: string
}

/** Learnt cards due for review across courses, most overdue first. */
export function dueItems(courses: readonly Course[], memory: MemoryBook, now: number): DrillItem[] {
  const seen = new Set<string>()
  const items: DrillItem[] = []
  for (const course of courses) {
    for (const card of repertoireFor(course).cards) {
      const entry = memory[card.id]
      if (!card.reviewed || !entry || !isDue(entry, now) || seen.has(card.id)) continue
      seen.add(card.id)
      items.push({ card, side: card.side, courseTitle: course.title })
    }
  }
  return items.toSorted((a, b) => (memory[a.card.id]?.dueAt ?? 0) - (memory[b.card.id]?.dueAt ?? 0))
}

/** Learnt cards of a course in random order, for practice outside the schedule. */
export function practiceItems(course: Course, memory: MemoryBook, rng: Rng, limit: number): DrillItem[] {
  const learnt = repertoireFor(course).cards.filter((card) => card.reviewed && card.id in memory)
  return shuffle(learnt, rng)
    .slice(0, limit)
    .map((card) => ({ card, side: card.side, courseTitle: course.title }))
}

export type DrillPhase =
  /** Waiting for the player's answer. */
  | 'ask'
  /** Answered wrongly: the correct move is shown and must be played. */
  | 'reveal'
  /** The course move is on the board. */
  | 'answered'
  | 'done'

export interface DrillResult {
  cardId: string
  grade: Grade
}

export interface DrillState {
  index: number
  phase: DrillPhase
  hinted: boolean
  results: readonly DrillResult[]
}

export type DrillAction =
  /** `ms`: thinking time since the position appeared. */
  { type: 'answer'; move: UciMove; ms: number } | { type: 'hint' } | { type: 'next' }

export const initialDrillState = (items: readonly DrillItem[]): DrillState => ({
  index: 0,
  phase: items.length > 0 ? 'ask' : 'done',
  hinted: false,
  results: [],
})

export interface Outcome {
  correct: boolean
  /** Set for the first answer to a card, which is the one the scheduler records. */
  grade: Grade | null
}

/** What an answer means in the current state; `null` when no answer is expected. */
export function assess(
  items: readonly DrillItem[],
  state: DrillState,
  move: UciMove,
  ms: number,
): Outcome | null {
  const item = items[state.index]
  if (!item || (state.phase !== 'ask' && state.phase !== 'reveal')) return null
  const correct = sameMove(move, item.card.uci)
  if (state.phase === 'reveal') return { correct, grade: null }
  return { correct, grade: gradeAnswer({ correct, hinted: state.hinted, ms }) }
}

export function drillReducer(
  items: readonly DrillItem[],
  state: DrillState,
  action: DrillAction,
): DrillState {
  switch (action.type) {
    case 'answer': {
      const outcome = assess(items, state, action.move, action.ms)
      if (!outcome) return state
      const item = items[state.index]
      const results =
        outcome.grade && item
          ? [...state.results, { cardId: item.card.id, grade: outcome.grade }]
          : state.results
      if (outcome.correct) return { ...state, phase: 'answered', results }
      return { ...state, phase: 'reveal', results }
    }
    case 'hint':
      return state.phase === 'ask' ? { ...state, hinted: true } : state
    case 'next':
      if (state.phase !== 'answered') return state
      if (state.index + 1 >= items.length) return { ...state, phase: 'done' }
      return { ...state, index: state.index + 1, phase: 'ask', hinted: false }
  }
}

/** The grade given to the current card, once answered. */
export const currentGrade = (items: readonly DrillItem[], state: DrillState): Grade | undefined =>
  state.results.find((result) => result.cardId === items[state.index]?.card.id)?.grade

export interface DrillBoard {
  fen: string
  lastMove: UciMove | null
  shapes: readonly PgnShape[]
}

export function drillBoard(items: readonly DrillItem[], state: DrillState): DrillBoard | null {
  const item = items[state.index]
  if (!item || state.phase === 'done') return null
  const { card } = item
  if (state.phase === 'answered') return { fen: card.fenAfter, lastMove: card.uci, shapes: [] }
  const lastMove = card.history.at(-1)?.uci ?? null
  const { from, to } = card.uci
  const shapes: PgnShape[] =
    state.phase === 'reveal'
      ? [{ orig: from, dest: to, brush: 'green' }]
      : state.hinted
        ? [{ orig: from, brush: 'green' }]
        : []
  return { fen: card.fen, lastMove, shapes }
}

export interface DrillSummary {
  total: number
  /** Answered correctly at the first attempt. */
  correct: number
  byGrade: Readonly<Record<Grade, number>>
}

export function summarise(results: readonly DrillResult[]): DrillSummary {
  const byGrade: Record<Grade, number> = { again: 0, hard: 0, good: 0, easy: 0 }
  for (const { grade } of results) byGrade[grade] += 1
  return { total: results.length, correct: results.length - byGrade.again, byGrade }
}
