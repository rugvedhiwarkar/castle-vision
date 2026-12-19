import { conceptCardStore } from '@/features/cards/conceptCards'
import type { Grade as MemoryGrade } from '@/features/openings/srs'
import type { Grade as PlayoutGrade } from '../playout/judge'
import type { DrillVerdict } from './drills'

/**
 * Endgame concept cards (docs/plans/endgame-course.md, "Review"): one card per ending. A miss in
 * drills or a play-out creates or lapses the card; a review draws a fresh drill position of that
 * ending, so the method is learnt, not one position.
 */

export {
  afterPractice,
  dueCards as dueEndings,
  reviewCard,
  type ConceptCards,
} from '@/features/cards/conceptCards'

export const conceptCardsStore = conceptCardStore('endgames.cards')

/** How a review answer grades the card: a miss again, a slower win hard, the right move good. */
export function reviewGrade(verdict: DrillVerdict): MemoryGrade {
  if (verdict.kind === 'best') return 'good'
  return verdict.kind === 'slower' ? 'hard' : 'again'
}

export const missedPlayout = (grade: PlayoutGrade): boolean => grade === 'missed'
