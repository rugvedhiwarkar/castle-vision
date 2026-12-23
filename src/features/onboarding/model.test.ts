import { describe, expect, it } from 'vitest'
import type { Course } from '@/features/openings/course'
import type { Level } from '@/features/profiles/level'
import {
  canGoBack,
  firstStep,
  startWelcome,
  stepsOf,
  welcomeChanges,
  welcomeReducer,
  type Interest,
  type WelcomeAction,
  type WelcomeAnswers,
  type WelcomeState,
} from './model'

const ANSWERS: WelcomeAnswers = {
  name: 'Player',
  color: 'blue',
  avatar: null,
  level: null,
  interests: ['openings', 'tactics', 'middlegame', 'endgames'],
  minutes: 30,
}

const run = (state: WelcomeState, ...actions: WelcomeAction[]) => actions.reduce(welcomeReducer, state)

describe('the welcome', () => {
  it('walks the steps in order from where the run began', () => {
    expect(stepsOf(startWelcome('hello', ANSWERS))).toEqual([
      'hello',
      'name',
      'level',
      'goals',
      'games',
      'coach',
      'start',
    ])
    expect(stepsOf(startWelcome('level', ANSWERS))).toEqual(['level', 'goals', 'games', 'coach', 'start'])
    expect(run(startWelcome('hello', ANSWERS), { type: 'next' }, { type: 'skip' }).step).toBe('level')
  })

  it('goes back no further than its first step', () => {
    const start = startWelcome('name', ANSWERS)
    expect(canGoBack(start)).toBe(false)
    expect(welcomeReducer(start, { type: 'back' })).toBe(start)
    expect(run(start, { type: 'next' }, { type: 'back' }).step).toBe('name')
  })

  it('stops at the last step', () => {
    const nexts = Array.from({ length: 6 }, (): WelcomeAction => ({ type: 'next' }))
    expect(run(startWelcome('level', ANSWERS), ...nexts).step).toBe('start')
  })

  it('saves only what was answered with Next', () => {
    const state = run(
      startWelcome('hello', ANSWERS),
      { type: 'next' },
      { type: 'answer', patch: { name: 'Asha', color: 'green', avatar: 'fox' } },
      { type: 'next' },
      { type: 'answer', patch: { level: { band: 'club', rating: 1550 } } },
      { type: 'skip' },
      { type: 'answer', patch: { interests: ['endgames'], minutes: 20 } },
      { type: 'next' },
      { type: 'next' },
      // The coach's AI step saves its key itself; leaving it with Later saves nothing here.
      { type: 'skip' },
    )
    expect(state.step).toBe('start')
    expect(welcomeChanges(state)).toEqual({
      profile: { name: 'Asha', color: 'green', avatar: 'fox' },
      plan: { minutes: 20, interests: ['endgames'] },
    })
  })

  it('forgets an answer when its step is skipped after Back', () => {
    const state = run(
      startWelcome('level', { ...ANSWERS, level: { band: 'beginner', rating: 600 } }),
      { type: 'next' },
      { type: 'back' },
      { type: 'skip' },
    )
    expect(welcomeChanges(state)).toEqual({})
  })
})

const course = (id: string, category: Course['category'], min: number, max: number): Course => ({
  id,
  title: id,
  category,
  kind: 'lessons',
  side: 'white',
  level: { min, max },
  tagline: `${id} tagline`,
  description: '',
  chapters: [],
})
const pathOf = (each: Course) => `/courses/${each.id}`

describe('firstStep', () => {
  const courses = [
    course('principles', 'openings', 400, 1200),
    course('vienna', 'openings', 1200, 2000),
    course('middlegame', 'middlegame', 800, 1400),
    course('endgames', 'endgames', 800, 1300),
  ]
  const to = (level: Level | null, interests: readonly Interest[]) =>
    firstStep(level, interests, courses, pathOf).to

  it('starts someone new to chess on the board when there is no beginners’ course', () => {
    expect(to({ band: 'new', rating: 400 }, ['endgames'])).toBe('/coordinates')
  })

  it('starts players still learning the rules on the beginners’ course', () => {
    const withBasics = [course('first-moves', 'basics', 400, 600), ...courses]
    const first = (level: Level) => firstStep(level, ['endgames'], withBasics, pathOf).to
    expect(first({ band: 'new', rating: 400 })).toBe('/courses/first-moves')
    expect(first({ band: 'beginner', rating: 600 })).toBe('/courses/first-moves')
    expect(first({ band: 'beginner', rating: 750 })).not.toBe('/courses/first-moves')
    expect(first({ band: 'improving', rating: 1050 })).toBe('/courses/endgames')
  })

  it('suggests a course for the level in the first area ticked', () => {
    expect(to({ band: 'improving', rating: 1050 }, ['openings'])).toBe('/courses/principles')
    expect(to({ band: 'club', rating: 1550 }, ['openings'])).toBe('/courses/vienna')
    expect(to({ band: 'club', rating: 1550 }, ['endgames', 'openings'])).toBe('/courses/vienna')
    expect(to({ band: 'improving', rating: 1050 }, ['middlegame'])).toBe('/courses/middlegame')
  })

  it('suggests puzzles for tactics, or when no course fits', () => {
    expect(to({ band: 'improving', rating: 1050 }, ['tactics', 'openings'])).toBe('/puzzles')
    expect(to({ band: 'strong', rating: 2300 }, ['openings'])).toBe('/puzzles')
  })

  it('takes every area and any level when nothing is known', () => {
    expect(to(null, [])).toBe('/courses/principles')
  })
})
