import { describe, expect, it } from 'vitest'
import { profileNamespace, PROFILES_KEY, readActiveProfileId } from './names'

const storageWith = (value: string | null) => ({
  getItem: (key: string) => (key === PROFILES_KEY ? value : null),
})

describe('profileNamespace', () => {
  it('keeps the plain name for the default profile', () => {
    expect(profileNamespace('default')).toBe('castle-vision')
    expect(profileNamespace('p1')).toBe('castle-vision@p1')
  })
})

describe('readActiveProfileId', () => {
  it('reads the active profile from the stored list', () => {
    expect(readActiveProfileId(storageWith('{"v":1,"data":{"active":"p1","profiles":[]}}'))).toBe('p1')
  })

  it('falls back to the default profile for anything unexpected', () => {
    expect(readActiveProfileId(undefined)).toBe('default')
    expect(readActiveProfileId(storageWith(null))).toBe('default')
    expect(readActiveProfileId(storageWith('not json'))).toBe('default')
    expect(readActiveProfileId(storageWith('{"v":1,"data":{"active":"../evil"}}'))).toBe('default')
    expect(readActiveProfileId(storageWith('{"v":1,"data":null}'))).toBe('default')
  })
})
