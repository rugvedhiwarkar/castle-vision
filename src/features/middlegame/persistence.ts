import { z } from 'zod'
import { afterPractice, conceptCardStore, type ConceptCards } from '@/features/cards/conceptCards'
import { mergeLists } from '@/lib/storage/merges'
import { createPersistentStore } from '@/lib/storage/persistentStore'

/**
 * What the course keeps: a concept card per motif or rule, and which review positions the player
 * has already met, so that a review shows a fresh one.
 */

export const middlegameCardsStore = conceptCardStore('middlegame.cards')

/** Enough to keep reviews fresh for a long time; the oldest are forgotten first. */
const MAX_SEEN = 3000

export const seenPositionsStore = createPersistentStore({
  key: 'middlegame.seen',
  cloud: true,
  version: 1,
  schema: z.array(z.string().min(1)),
  fallback: [],
  // Positions met on either device count as seen.
  merge: (versions) => mergeLists(versions, (id) => id).slice(-MAX_SEEN),
})

/** `seen` with `ids` added at the end, without repeats and within the limit. */
export const addSeen = (seen: readonly string[], ids: readonly string[]): string[] => {
  const added = new Set(ids)
  return [...seen.filter((id) => !added.has(id)), ...added].slice(-MAX_SEEN)
}

/** `cards` after a practice session: each card missed lapses once, so the review brings it back. */
export const afterSession = (cards: ConceptCards, missed: readonly string[], now: number): ConceptCards =>
  [...new Set(missed)].reduce((all, card) => afterPractice(all, card, true, now), cards)

/** Records a finished practice session. */
export function recordPractice(missedCards: readonly string[], shown: readonly string[], now: number): void {
  middlegameCardsStore.set((cards) => afterSession(cards, missedCards, now))
  seenPositionsStore.set((seen) => addSeen(seen, shown))
}
