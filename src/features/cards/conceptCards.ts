import { z } from 'zod'
import { memorySchema, mergeMemories } from '@/features/openings/persistence'
import { isDue, review, type Grade, type Memory } from '@/features/openings/srs'
import { createPersistentStore, type PersistentStore } from '@/lib/storage/persistentStore'

/**
 * Concept cards: one card per idea (an ending, an opening rule) rather than per position,
 * scheduled by FSRS like the opening cards. A miss in practice creates or lapses the card; a
 * review draws a fresh position of that idea, so the idea is learnt, not one position. The
 * endgame course's cards came first (docs/plans/endgame-course.md, "Review"); the opening
 * principles share this module (docs/plans/opening-principles-course.md, "Review").
 */

export type ConceptCards = Readonly<Record<string, Memory>>

/** A store of concept cards under `key` (each feature keeps its own). */
export const conceptCardStore = (key: string): PersistentStore<ConceptCards> =>
  createPersistentStore({
    key,
    cloud: true,
    version: 1,
    schema: z.record(z.string().min(1), memorySchema),
    fallback: {},
    merge: mergeMemories,
  })

/** `cards` after a review of `id`'s card. */
export const reviewCard = (cards: ConceptCards, id: string, grade: Grade, now: number): ConceptCards => ({
  ...cards,
  [id]: review(cards[id], grade, now),
})

/**
 * `cards` after practice outside the review: a miss lapses the card (creating it if needed);
 * success leaves the schedule alone, so practice never pushes a review further away.
 */
export const afterPractice = (cards: ConceptCards, id: string, missed: boolean, now: number): ConceptCards =>
  missed ? reviewCard(cards, id, 'again', now) : cards

/** The ids whose card is due, most overdue first. */
export const dueCards = (cards: ConceptCards, now: number): string[] =>
  Object.entries(cards)
    .filter(([, memory]) => isDue(memory, now))
    .toSorted(([, a], [, b]) => a.dueAt - b.dueAt)
    .map(([id]) => id)
