import type { Course } from '@/features/openings/course'
import { suitsLevel } from '@/features/openings/course'
import { FOCUS_AREAS, type DailyMinutes, type FocusArea as Interest } from '@/features/plan/plan'
import type { Level, LevelBandId } from '@/features/profiles/level'
import type { ProfileLook } from '@/features/profiles/model'

/**
 * The first-run welcome (docs/plans/onboarding.md): one question per screen, every one
 * optional. Pure, so the order of the steps and what an answer means can be tested.
 */

export const WELCOME_STEPS = ['hello', 'name', 'level', 'goals', 'games', 'coach', 'start'] as const
export type WelcomeStep = (typeof WELCOME_STEPS)[number]

/** Where a run may begin: the start for a new player, later for a new profile or a missing level. */
export const WELCOME_ENTRIES = ['hello', 'name', 'level'] as const satisfies readonly WelcomeStep[]
export type WelcomeEntry = (typeof WELCOME_ENTRIES)[number]

export { FOCUS_AREAS as INTERESTS, type FocusArea as Interest } from '@/features/plan/plan'

export const INTEREST_LABELS: Readonly<Record<Interest, string>> = {
  openings: 'Openings',
  tactics: 'Tactics',
  middlegame: 'Middlegame plans',
  endgames: 'Endgames',
}

export interface WelcomeAnswers extends ProfileLook {
  name: string
  level: Level | null
  interests: readonly Interest[]
  minutes: DailyMinutes
}

export interface WelcomeState {
  step: WelcomeStep
  /** The step this run began at; Back stops there. */
  first: WelcomeEntry
  answers: WelcomeAnswers
  /** Steps left with Next rather than Skip: only their answers are saved. */
  answered: readonly WelcomeStep[]
}

export type WelcomeAction =
  { type: 'answer'; patch: Partial<WelcomeAnswers> } | { type: 'next' } | { type: 'skip' } | { type: 'back' }

/** Steps that ask nothing, so moving on from them answers nothing. */
const SILENT_STEPS: ReadonlySet<WelcomeStep> = new Set(['hello', 'games', 'coach', 'start'])

export const startWelcome = (first: WelcomeEntry, answers: WelcomeAnswers): WelcomeState => ({
  step: first,
  first,
  answers,
  answered: [],
})

const indexOf = (step: WelcomeStep): number => WELCOME_STEPS.indexOf(step)

const stepAfter = (step: WelcomeStep): WelcomeStep => WELCOME_STEPS[indexOf(step) + 1] ?? step

/** The steps this run shows, from its first to the end. */
export const stepsOf = (state: Pick<WelcomeState, 'first'>): readonly WelcomeStep[] =>
  WELCOME_STEPS.slice(indexOf(state.first))

export const canGoBack = (state: WelcomeState): boolean => indexOf(state.step) > indexOf(state.first)

export function welcomeReducer(state: WelcomeState, action: WelcomeAction): WelcomeState {
  switch (action.type) {
    case 'answer':
      return { ...state, answers: { ...state.answers, ...action.patch } }
    case 'next': {
      const settled = SILENT_STEPS.has(state.step) || state.answered.includes(state.step)
      return {
        ...state,
        step: stepAfter(state.step),
        answered: settled ? state.answered : [...state.answered, state.step],
      }
    }
    case 'skip':
      return {
        ...state,
        step: stepAfter(state.step),
        answered: state.answered.filter((step) => step !== state.step),
      }
    case 'back':
      return canGoBack(state)
        ? { ...state, step: WELCOME_STEPS[indexOf(state.step) - 1] ?? state.step }
        : state
  }
}

/** What finishing the welcome saves: only the answers given with Next. */
export interface WelcomeChanges {
  profile?: ProfileLook & { name: string }
  level?: Level
  plan?: { minutes: DailyMinutes; interests: readonly Interest[] }
}

export function welcomeChanges({ answers, answered }: WelcomeState): WelcomeChanges {
  return {
    ...(answered.includes('name') && {
      profile: { name: answers.name, color: answers.color, avatar: answers.avatar },
    }),
    ...(answered.includes('level') && answers.level && { level: answers.level }),
    ...(answered.includes('goals') && {
      plan: { minutes: answers.minutes, interests: answers.interests },
    }),
  }
}

/** The page the welcome's last step suggests. */
export interface FirstStep {
  title: string
  detail: string
  to: string
}

const COORDINATES: FirstStep = {
  title: 'Learn the board',
  detail: 'Find your way around the squares first: every lesson and move uses them.',
  to: '/coordinates',
}

const PUZZLES: FirstStep = {
  title: 'Solve your first puzzles',
  detail: 'Short tactics near your level; your puzzle rating settles as you go.',
  to: '/puzzles',
}

/** Bands still learning the rules: their first step is the beginners' course, whatever they ticked. */
const LEARNING_THE_RULES: ReadonlySet<LevelBandId> = new Set(['new', 'beginner'])

/**
 * One place to begin. Someone new to chess, or still unsure of the rules, starts with the
 * beginners' course (the board, when there is none). Anyone else gets a course written for their
 * level in the first area they ticked, or puzzles for tactics, or when no course fits.
 */
export function firstStep(
  level: Level | null,
  interests: readonly Interest[],
  courses: readonly Course[],
  pathOf: (course: Course) => string,
): FirstStep {
  const rating = level?.rating ?? null
  const fits = (course: Course) => rating === null || suitsLevel(course, rating)
  const toCourse = (course: Course): FirstStep => ({
    title: course.title,
    detail: course.tagline,
    to: pathOf(course),
  })
  if (level && LEARNING_THE_RULES.has(level.band)) {
    const basics = courses.find((candidate) => candidate.category === 'basics' && fits(candidate))
    if (basics) return toCourse(basics)
    if (level.band === 'new') return COORDINATES
  }
  for (const interest of interests.length > 0 ? interests : FOCUS_AREAS) {
    if (interest === 'tactics') return PUZZLES
    const course = courses.find((candidate) => candidate.category === interest && fits(candidate))
    if (course) return toCourse(course)
  }
  return PUZZLES
}
