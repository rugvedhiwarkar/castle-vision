import { describe, expect, it, vi } from 'vitest'
import { accountStateOf, fetchAccount, signInMessage, signInUrl } from './account'

const ACCOUNT = {
  id: '80351110224678912',
  name: 'Asha',
  avatarUrl: 'https://cdn.discordapp.com/avatars/8/a.png',
}
const PROFILE = '0f8fad5b-d9cb-469f-a165-70867728950e'

describe('accountStateOf', () => {
  it('reads who is signed in, or nobody', () => {
    expect(accountStateOf(200, { account: ACCOUNT })).toEqual({ phase: 'signed-in', account: ACCOUNT })
    expect(accountStateOf(200, { account: null })).toEqual({ phase: 'signed-out' })
  })

  it('treats anything else as no community here', () => {
    expect(accountStateOf(503, { error: 'not running' })).toEqual({ phase: 'unavailable' })
    expect(accountStateOf(200, null)).toEqual({ phase: 'unavailable' })
    expect(accountStateOf(200, { account: { id: 'x' } })).toEqual({ phase: 'unavailable' })
  })
})

describe('fetchAccount', () => {
  it('asks for this profile’s account', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ account: ACCOUNT }))
    expect(await fetchAccount(PROFILE, { fetch })).toEqual({ phase: 'signed-in', account: ACCOUNT })
    expect(fetch.mock.calls[0]?.[1]?.headers).toEqual({ 'x-castle-profile': PROFILE })
  })

  it('is unavailable when the app’s page answers or nothing does', async () => {
    const page = vi.fn<typeof globalThis.fetch>(async () => new Response('<!doctype html>', { status: 200 }))
    expect(await fetchAccount(PROFILE, { fetch: page })).toEqual({ phase: 'unavailable' })
    const offline = vi.fn<typeof globalThis.fetch>(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await fetchAccount(PROFILE, { fetch: offline })).toEqual({ phase: 'unavailable' })
  })
})

describe('signInUrl', () => {
  it('starts the sign-in for the profile', () => {
    expect(signInUrl(PROFILE)).toBe(`/api/auth/discord/start?profile=${PROFILE}`)
  })
})

describe('signInMessage', () => {
  const signedIn = { phase: 'signed-in', account: ACCOUNT } as const
  const signedOut = { phase: 'signed-out' } as const

  it('says a sign-in worked only while the account is signed in', () => {
    expect(signInMessage('signed-in', signedIn)).toBe('You are signed in with Discord.')
    expect(signInMessage('signed-in', signedOut)).toBeNull()
  })

  it('reports a failed sign-in only while signed out', () => {
    expect(signInMessage('cancelled', signedOut)).toMatch(/cancelled/)
    expect(signInMessage('cancelled', signedIn)).toBeNull()
  })

  it('says nothing without a known result, or before the account is known', () => {
    expect(signInMessage(null, signedOut)).toBeNull()
    expect(signInMessage('forged', signedOut)).toBeNull()
    expect(signInMessage('toString', signedOut)).toBeNull()
    expect(signInMessage('signed-in', { phase: 'loading' })).toBeNull()
  })
})
