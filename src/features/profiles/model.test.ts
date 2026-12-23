import { describe, expect, it } from 'vitest'
import {
  activeProfile,
  addProfile,
  DEFAULT_PROFILE,
  initialOf,
  ProfileRemovalError,
  profilesOf,
  removeProfile,
  uniqueName,
  updateProfile,
  withActive,
  withoutActive,
  type ProfilesState,
} from './model'

const EMPTY: ProfilesState = { active: 'default', profiles: [] }

describe('profiles', () => {
  it('starts with the default profile', () => {
    expect(profilesOf(EMPTY)).toEqual([DEFAULT_PROFILE])
    expect(activeProfile(EMPTY)).toBe(DEFAULT_PROFILE)
  })

  it('adds a profile without switching to it', () => {
    const state = addProfile(EMPTY, { name: '  Asha   K ', color: 'green' }, { id: 'p1', now: 5 })
    expect(state.profiles).toEqual([
      DEFAULT_PROFILE,
      { id: 'p1', name: 'Asha K', color: 'green', avatar: null, ratingGoal: null, level: null, createdAt: 5 },
    ])
    expect(activeProfile(state).id).toBe('default')
    expect(activeProfile(withActive(state, 'p1')).name).toBe('Asha K')
  })

  it('ignores a switch to an unknown profile, and falls back when the active one is gone', () => {
    expect(withActive(EMPTY, 'nobody')).toBe(EMPTY)
    expect(activeProfile({ active: 'gone', profiles: [DEFAULT_PROFILE] })).toBe(DEFAULT_PROFILE)
  })

  it('keeps names unique, ignoring case', () => {
    const state = addProfile(EMPTY, { name: 'player', color: 'red' }, { id: 'p1', now: 0 })
    expect(state.profiles[1]?.name).toBe('player 2')
    expect(uniqueName(state, 'PLAYER')).toBe('PLAYER 3')
    expect(uniqueName(state, '   ')).toBe('Player 3')
    expect(uniqueName(state, 'Player', 'default')).toBe('Player')
  })

  it('updates a profile', () => {
    const state = updateProfile(EMPTY, 'default', { name: 'Rook Lover', ratingGoal: 1500, color: 'teal' })
    expect(activeProfile(state)).toMatchObject({ name: 'Rook Lover', ratingGoal: 1500, color: 'teal' })
  })

  it('removes profiles, but never the one in use', () => {
    const state = addProfile(EMPTY, { name: 'Guest', color: 'slate' }, { id: 'p1', now: 0 })
    expect(profilesOf(removeProfile(state, 'p1'))).toEqual([DEFAULT_PROFILE])
    expect(() => removeProfile(state, 'default')).toThrow(ProfileRemovalError)
    const switched = withActive(state, 'p1')
    expect(profilesOf(removeProfile(switched, 'default')).map((profile) => profile.id)).toEqual(['p1'])
  })

  it('leaves a shared computer with the next profile, or a fresh one in place of the only one', () => {
    const two = withActive(addProfile(EMPTY, { name: 'Asha', color: 'green' }, { id: 'p1', now: 5 }), 'p1')
    expect(withoutActive(two, { id: 'fresh', now: 9 })).toEqual({
      active: 'default',
      profiles: [DEFAULT_PROFILE],
    })
    const alone: ProfilesState = { active: 'p1', profiles: two.profiles.slice(1) }
    expect(withoutActive(alone, { id: 'fresh', now: 9 })).toEqual({
      active: 'fresh',
      profiles: [{ ...DEFAULT_PROFILE, id: 'fresh', createdAt: 9 }],
    })
    expect(withoutActive(EMPTY, { id: 'fresh', now: 9 }).active).toBe('fresh')
  })

  it('takes the initial from the name', () => {
    expect(initialOf(' rugby')).toBe('R')
    expect(initialOf('')).toBe('?')
  })
})
