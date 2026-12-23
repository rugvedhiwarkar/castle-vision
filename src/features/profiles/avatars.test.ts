import { describe, expect, it } from 'vitest'
import { avatarPicture } from './avatarPictures'
import { AVATAR_GROUPS, AVATAR_IDS } from './avatars'
import { AVATAR_COLORS } from './model'

describe('avatars', () => {
  it('are all different and each have a picture', () => {
    expect(new Set(AVATAR_IDS).size).toBe(AVATAR_IDS.length)
    expect(AVATAR_IDS.filter((id) => !avatarPicture(id))).toEqual([])
  })

  it('fill the picker’s rows, as the colours do', () => {
    for (const { avatars } of AVATAR_GROUPS) expect(avatars).toHaveLength(AVATAR_COLORS.length)
  })
})
