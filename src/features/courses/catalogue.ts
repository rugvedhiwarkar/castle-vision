import { BookOpen, Brain, Crown, Flame, Library, Shield, Sprout, Target, type LucideIcon } from 'lucide-react'
import { COACH } from '@/features/coach/persona'
import type { CourseCategory as CourseCategoryId } from '@/features/openings/course'

export interface CourseCategory {
  /** Courses whose `category` matches are listed under it. */
  id: CourseCategoryId | 'tactics' | 'attacking' | 'defending'
  title: string
  icon: LucideIcon
  description: string
}

/** Every kind of course, in the order they are listed; a category shows only once it has courses. */
export const COURSE_CATEGORIES: readonly CourseCategory[] = [
  {
    id: 'basics',
    title: 'Getting started',
    icon: Sprout,
    description: 'How to play chess: the board, the pieces, the rules and your first games.',
  },
  {
    id: 'openings',
    title: 'Openings',
    icon: BookOpen,
    description:
      'Repertoires for White and Black, taught move by move and kept fresh with spaced repetition.',
  },
  {
    id: 'middlegame',
    title: 'Middlegame',
    icon: Brain,
    description: 'How to think, spot tactics, make a plan, attack the king and defend your own.',
  },
  {
    id: 'endgames',
    title: 'Endgames',
    icon: Crown,
    description:
      'The essential endings, from the basic mates to rook endgames, practised against perfect defence.',
  },
  {
    id: 'books',
    title: 'Classic books',
    icon: Library,
    description: `Courses built on the great chess books that are free for everyone, in the author’s words with ${COACH.name} beside them.`,
  },
  {
    id: 'tactics',
    title: 'Tactics',
    icon: Target,
    description: 'Motifs explained one by one, then drilled with puzzles that use them.',
  },
  {
    id: 'attacking',
    title: 'Attacking',
    icon: Flame,
    description: 'How to build an attack on the king, and when to strike.',
  },
  {
    id: 'defending',
    title: 'Defending',
    icon: Shield,
    description: 'Spotting threats early and holding difficult positions.',
  },
]
