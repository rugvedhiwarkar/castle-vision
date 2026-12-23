import { describe, expect, it } from 'vitest'
import type { AccountState } from '@/features/community/account'
import { COURSES } from '@/features/openings/courses'
import { ownPage } from './askedPage'
import { gatedFeature, OPEN_CHAPTERS } from './features'
import { gateAnswer, withAnswer, type GateInput } from './gate'

const SIGNED_OUT: AccountState = { phase: 'signed-out', providers: ['google'] }
const SIGNED_IN: AccountState = {
  phase: 'signed-in',
  account: {
    id: 'a'.repeat(32),
    name: 'Asha',
    avatarUrl: null,
    identities: [{ provider: 'google', name: 'Asha' }],
  },
  providers: ['google'],
  cloudSave: true,
}

const ask = (input: Partial<GateInput>) =>
  gateAnswer({ account: SIGNED_OUT, remembered: false, openUntil: 0, now: 100, ...input })

const page = (path: string | null) => ownPage(path, 'https://castle.example')

describe('gatedFeature', () => {
  it.each([
    ['/plan', 'plan'],
    ['/stats', 'stats'],
    ['/games', 'games'],
    ['/games/abc', 'games'],
    ['/puzzles/woodpecker/new', 'woodpecker'],
    ['/puzzles/mistakes', 'blunders'],
    ['/openings/review', 'courses'],
    ['/courses/vienna/learn/gambit-ng8', 'courses'],
    ['/courses/vienna/drill', 'courses'],
    ['/courses/endgame-fundamentals/test/test-mates', 'courses'],
    ['/courses/first-moves/basics-review', 'courses'],
  ])('%s needs an account', (path, feature) => {
    expect(gatedFeature(path)).toBe(feature)
  })

  it.each([
    '/',
    '/puzzles',
    '/puzzles/storm',
    '/play',
    '/coordinates',
    '/opening-practice/3/play',
    '/endgames/ladder/drills',
    '/openings/explorer',
    '/analysis',
    '/courses',
    '/courses/vienna',
    '/courses/vienna/learn/introduction',
    '/courses/first-moves/basics/board',
    '/profile',
    '/privacy',
  ])('%s is open', (path) => {
    expect(gatedFeature(path)).toBeNull()
  })

  it('opens the introduction and the first lesson of every written course', () => {
    const expected = COURSES.filter((course) =>
      course.chapters.some((chapter) => chapter.pgn !== undefined),
    ).map(({ id, chapters }) => {
      const first = chapters.findIndex((chapter) => !chapter.demo)
      return [id, chapters.slice(0, first + 1).map((chapter) => chapter.id)]
    })
    expect(OPEN_CHAPTERS).toEqual(Object.fromEntries(expected))
  })
})

describe('gateAnswer', () => {
  it('asks a new, signed-out player to sign in', () => {
    expect(ask({})).toBe('sign-in')
  })

  it('opens for a signed-in player, and for a device signed in before when the server is down', () => {
    expect(ask({ account: SIGNED_IN })).toBe('open')
    expect(ask({ account: { phase: 'unavailable' }, remembered: true })).toBe('open')
    expect(ask({ account: { phase: 'loading' }, remembered: true })).toBe('open')
  })

  it('opens during the notice, and asks once it is over', () => {
    expect(ask({ openUntil: 101 })).toBe('open')
    expect(ask({ openUntil: 100 })).toBe('sign-in')
  })

  it('waits for what it does not know yet', () => {
    expect(ask({ account: { phase: 'loading' } })).toBe('waiting')
    expect(ask({ openUntil: undefined })).toBe('waiting')
  })

  it('says so when a new player cannot reach the server', () => {
    expect(ask({ account: { phase: 'unavailable' } })).toBe('unreachable')
  })

  it('never asks for a way in that is not there', () => {
    expect(ask({ account: { phase: 'signed-out', providers: [] } })).toBe('open')
  })
})

describe('withAnswer', () => {
  it('follows one profile and leaves the others', () => {
    expect(withAnswer(['a'], 'b', SIGNED_IN)).toEqual(['a', 'b'])
    expect(withAnswer(['a', 'b'], 'b', SIGNED_IN)).toEqual(['a', 'b'])
    expect(withAnswer(['a', 'b'], 'b', SIGNED_OUT)).toEqual(['a'])
    expect(withAnswer(['a', 'b'], 'b', { phase: 'unavailable' })).toEqual(['a', 'b'])
  })
})

describe('ownPage', () => {
  it('returns to the app’s own pages only', () => {
    expect(page('/plan?session=puzzles#x')).toBe('/plan?session=puzzles#x')
    for (const path of [null, '', 'plan', '//evil.example/x', '/\\evil.example', '/api/me', '/signed-in?a=1'])
      expect(page(path)).toBe('/')
  })
})
