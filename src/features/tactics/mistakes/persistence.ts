import { z } from 'zod'
import { mergeLists } from '@/lib/storage/merges'
import { createPersistentStore } from '@/lib/storage/persistentStore'

const reviewSchema = z.object({
  puzzleId: z.string().min(1),
  at: z.number().int().nonnegative(),
  solved: z.boolean(),
})

/** Reviews kept, newest first; old ones only matter while their puzzle is still pending. */
export const REVIEW_LIMIT = 5000

export const mistakeReviewsStore = createPersistentStore({
  key: 'tactics.mistakes.reviews',
  cloud: true,
  version: 1,
  schema: z.array(reviewSchema).max(REVIEW_LIMIT),
  fallback: [],
  // Reviews on two devices all count, newest first.
  merge: (versions) =>
    mergeLists(versions, (review) => `${review.puzzleId}@${review.at}`)
      .toSorted((a, b) => b.at - a.at)
      .slice(0, REVIEW_LIMIT),
})
