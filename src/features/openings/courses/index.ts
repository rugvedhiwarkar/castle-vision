import { SHARED_BUILD } from '@/app/buildConfig'
import type { Course } from '../course'
import { repertoireFor, type Card } from '../repertoire'
import { firstMoves } from './basics'
import { endgameFundamentals } from './endgames'
import { chessFundamentals } from './fundamentals'
import { middlegameFoundation } from './middlegame'
import { openingPrinciples } from './principles'
import { openingPrinciplesAdvanced } from './principles-advanced'
import { viennaCourse } from './vienna'

/**
 * The order also sets the daily voice queue (`npm run data:voice`). First Moves comes first, since new
 * players meet it first (the owner's choice, 2026-11-20); Chess Fundamentals, the newest, comes last.
 */
const ALL_COURSES: readonly Course[] = [
  firstMoves,
  openingPrinciples,
  viennaCourse,
  endgameFundamentals,
  middlegameFoundation,
  openingPrinciplesAdvanced,
  chessFundamentals,
]

/**
 * Every course this build offers. A shared build leaves out courses with nothing written
 * yet: testers see finished lessons, not plans or drafts.
 */
export const COURSES: readonly Course[] = ALL_COURSES.filter(
  (course) => !SHARED_BUILD || course.chapters.some((chapter) => chapter.pgn !== undefined),
)

export const findCourse = (id: string): Course | undefined => COURSES.find((course) => course.id === id)

/** The opening repertoires, the courses the opening stats and the training plan count. */
export const OPENING_COURSES: readonly Course[] = COURSES.filter((course) => course.kind === 'repertoire')

/** Every opening card once: a move shared by two repertoires is one card. */
export const openingCards = (): Card[] => [
  ...new Map(
    OPENING_COURSES.flatMap((course) => repertoireFor(course).cards).map((card) => [card.id, card]),
  ).values(),
]
