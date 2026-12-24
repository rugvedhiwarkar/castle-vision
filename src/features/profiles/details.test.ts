import { describe, expect, it } from 'vitest'
import { profileDetailsText, withProfileDetails } from './details'
import { DEFAULT_PROFILE, updateProfile, type ProfilesState } from './model'

const LEVEL = { band: 'club', rating: 1400, source: 'typed' } as const

const state = (name = 'Player'): ProfilesState => ({
  active: 'p1',
  profiles: [
    { id: 'p1', name, color: 'blue', avatar: null, ratingGoal: null, level: null, createdAt: 1 },
    { id: 'p2', name: 'Ben', color: 'green', avatar: null, ratingGoal: 1500, level: null, createdAt: 2 },
  ],
})

describe('profile details', () => {
  it('carry the active profile’s name, colour, picture, goal and level to another device’s profile', () => {
    const phone: ProfilesState = {
      active: 'x',
      profiles: [
        { id: 'x', name: 'Asha', color: 'red', avatar: 'owl', ratingGoal: 1600, level: LEVEL, createdAt: 9 },
      ],
    }
    const computer = withProfileDetails(state(), profileDetailsText(phone))
    expect(computer.profiles[0]).toEqual({
      id: 'p1',
      name: 'Asha',
      color: 'red',
      avatar: 'owl',
      ratingGoal: 1600,
      level: LEVEL,
      createdAt: 1,
    })
    expect(computer.profiles[1]).toEqual(state().profiles[1])
    expect(profileDetailsText(computer)).toBe(profileDetailsText(phone))
  })

  it('keep this device’s picture when the text has none known here', () => {
    const before: ProfilesState = {
      active: 'p1',
      profiles: [{ ...DEFAULT_PROFILE, id: 'p1', avatar: 'cat' }],
    }
    const details = { name: 'Asha', color: 'red', ratingGoal: null, level: null }
    for (const data of [details, { ...details, avatar: 'dragon' }])
      expect(withProfileDetails(before, JSON.stringify({ v: 1, data })).profiles[0]).toMatchObject({
        name: 'Asha',
        avatar: 'cat',
      })
    const letter = { ...details, avatar: null }
    expect(withProfileDetails(before, JSON.stringify({ v: 1, data: letter })).profiles[0]?.avatar).toBeNull()
  })

  it('keep the account’s name even where another profile has it, so syncing never renames the player', () => {
    const text = profileDetailsText(state('Ben'))
    const synced = withProfileDetails(state(), text)
    expect(profileDetailsText(synced)).toBe(text)
    // Leaving the name field without a change is no rename either.
    expect(updateProfile(synced, 'p1', { name: 'Ben' }).profiles[0]?.name).toBe('Ben')
  })

  it('change nothing when the text is unreadable or from a newer version', () => {
    const before = state()
    for (const text of ['', '{', '{"v":2,"data":{}}', '{"v":1,"data":{"name":""}}', '[]'])
      expect(withProfileDetails(before, text)).toBe(before)
  })
})
