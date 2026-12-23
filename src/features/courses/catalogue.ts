import { BookOpen, Brain, Crown, Flame, Library, Shield, Sprout, Target, type LucideIcon } from 'lucide-react'
import type { CourseCategory as CourseCategoryId } from '@/features/openings/course'

export interface CourseCategory {
  /** Courses whose `category` matches are listed under it. */
  id: CourseCategoryId | 'tactics' | 'attacking' | 'defending'
  title: string
  icon: LucideIcon
}

/** Every kind of course, in the order they are listed; a category shows only once it has courses. */
export const COURSE_CATEGORIES: readonly CourseCategory[] = [
  {
    id: 'basics',
    title: 'Getting started',
    icon: Sprout,
  },
  {
    id: 'openings',
    title: 'Openings',
    icon: BookOpen,
  },
  {
    id: 'middlegame',
    title: 'Middlegame',
    icon: Brain,
  },
  {
    id: 'endgames',
    title: 'Endgames',
    icon: Crown,
  },
  {
    id: 'books',
    title: 'Classic books',
    icon: Library,
  },
  {
    id: 'tactics',
    title: 'Tactics',
    icon: Target,
  },
  {
    id: 'attacking',
    title: 'Attacking',
    icon: Flame,
  },
  {
    id: 'defending',
    title: 'Defending',
    icon: Shield,
  },
]
