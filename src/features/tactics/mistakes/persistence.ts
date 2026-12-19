import { z } from 'zod'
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
  version: 1,
  schema: z.array(reviewSchema).max(REVIEW_LIMIT),
  fallback: [],
})
