import { startOfDay } from '@/lib/time'
import type { Card } from './repertoire'
import { isDue, type Memory } from './srs'

export type MemoryBook = Readonly<Record<string, Memory>>

export interface Progress {
  total: number
  /** Cards learnt at least once. */
  learnt: number
  /** Learnt cards whose review is due now (only cards that are reviewed at all). */
  due: number
}

export function progressOf(cards: readonly Card[], memory: MemoryBook, now: number): Progress {
  let learnt = 0
  let due = 0
  for (const card of cards) {
    const entry = memory[card.id]
    if (!entry) continue
    learnt += 1
    if (card.reviewed && isDue(entry, now)) due += 1
  }
  return { total: cards.length, learnt, due }
}

/** Cards first learnt today (local time), across every course, or only among `counted`. */
export function learntToday(memory: MemoryBook, now: number, counted?: ReadonlySet<string>): number {
  const today = startOfDay(now)
  return Object.entries(memory).filter(
    ([id, entry]) => entry.introducedAt >= today && (counted === undefined || counted.has(id)),
  ).length
}

/** How many more new cards may be introduced today. */
export const newAllowance = (
  newPerDay: number,
  memory: MemoryBook,
  now: number,
  counted?: ReadonlySet<string>,
): number => Math.max(0, newPerDay - learntToday(memory, now, counted))

/** The next `count` unlearnt cards, in teaching order. */
export function nextNewCards(cards: readonly Card[], memory: MemoryBook, count: number): Card[] {
  const result: Card[] = []
  for (const card of cards) {
    if (result.length >= count) break
    if (!memory[card.id]) result.push(card)
  }
  return result
}

/** The memory without the given cards: resetting a course forgets only that course's moves. */
export function forgetCards(memory: MemoryBook, cards: readonly Card[]): MemoryBook {
  const ids = new Set(cards.map((card) => card.id))
  return Object.fromEntries(Object.entries(memory).filter(([id]) => !ids.has(id)))
}
