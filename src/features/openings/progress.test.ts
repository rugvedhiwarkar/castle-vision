import { describe, expect, it } from 'vitest'
import type { Card } from './repertoire'
import { forgetCards, learntToday, newAllowance, nextNewCards, progressOf, type MemoryBook } from './progress'
import { review } from './srs'

const card = (id: string): Card => ({
  id,
  positionKey: id,
  fen: id,
  san: id,
  uci: { from: 'e2', to: 'e4' },
  fenAfter: id,
  side: 'white',
  reviewed: true,
  chapterId: 'c',
  history: [],
  comment: '',
})

const CARDS = ['a', 'b', 'c', 'd'].map(card)
const HOUR = 3_600_000
/** Local noon, so "earlier today" and "yesterday" are unambiguous in any time zone. */
const NOON = new Date(2026, 0, 10, 12).getTime()

describe('progress', () => {
  const memory: MemoryBook = {
    a: review(undefined, 'good', NOON - 30 * HOUR), // learnt yesterday, long due
    b: review(undefined, 'good', NOON - HOUR), // learnt today, due 10 minutes later
    c: { ...review(undefined, 'good', NOON - HOUR), dueAt: NOON + HOUR }, // learnt today, not due yet
    other: review(undefined, 'good', NOON - 2 * HOUR), // another course's card, learnt today
  }

  it('counts learnt and due cards of a course', () => {
    expect(progressOf(CARDS, memory, NOON)).toEqual({ total: 4, learnt: 3, due: 2 })
    expect(progressOf([], memory, NOON)).toEqual({ total: 0, learnt: 0, due: 0 })
  })

  it('counts cards learnt today across courses', () => {
    expect(learntToday(memory, NOON)).toBe(3)
    expect(learntToday(memory, NOON + 24 * HOUR)).toBe(0)
  })

  it('limits new cards per day', () => {
    expect(newAllowance(10, memory, NOON)).toBe(7)
    expect(newAllowance(2, memory, NOON)).toBe(0)
    expect(newAllowance(2, memory, NOON + 24 * HOUR)).toBe(2)
  })

  it('offers unlearnt cards in teaching order', () => {
    expect(nextNewCards(CARDS, memory, 5).map((c) => c.id)).toEqual(['d'])
    expect(nextNewCards(CARDS, {}, 2).map((c) => c.id)).toEqual(['a', 'b'])
    expect(nextNewCards(CARDS, {}, 0)).toEqual([])
  })

  it('forgets only the given cards', () => {
    expect(Object.keys(forgetCards(memory, CARDS.slice(0, 2))).toSorted()).toEqual(['c', 'other'])
    expect(forgetCards(memory, [])).toEqual(memory)
  })
})
