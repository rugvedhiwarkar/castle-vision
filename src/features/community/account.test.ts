import { describe, expect, it, vi } from 'vitest'
import {
  accountMenu,
  accountStateOf,
  fetchAccount,
  removeSignInMethod,
  signInMessage,
  signInUrl,
  type AccountState,
} from './account'

const ACCOUNT = {
  id: '0123456789abcdef0123456789abcdef',
  name: 'Asha',
  avatarUrl: 'https://cdn.discordapp.com/avatars/8/a.png',
  identities: [{ provider: 'discord' as const, name: 'Asha' }],
}
const PROVIDERS = ['discord', 'google', 'lichess'] as const
const PROFILE = '0f8fad5b-d9cb-469f-a165-70867728950e'

describe('accountStateOf', () => {
  it('reads who is signed in, or nobody, and the ways to sign in offered', () => {
    expect(accountStateOf(200, { account: ACCOUNT, providers: PROVIDERS, cloudSave: true })).toEqual({
      phase: 'signed-in',
      account: ACCOUNT,
      providers: PROVIDERS,
      cloudSave: true,
    })
    // An older server says nothing of cloud save: it has none.
    expect(accountStateOf(200, { account: ACCOUNT, providers: PROVIDERS })).toMatchObject({
      cloudSave: false,
    })
    expect(accountStateOf(200, { account: null, providers: ['lichess'] })).toEqual({
      phase: 'signed-out',
      providers: ['lichess'],
    })
  })

  it('accepts a Lichess account without a picture, and leaves out ways it does not know', () => {
    const lichess = { ...ACCOUNT, avatarUrl: null, identities: [{ provider: 'lichess', name: 'asha' }] }
    expect(accountStateOf(200, { account: lichess, providers: ['lichess', 'apple'] })).toMatchObject({
      phase: 'signed-in',
      providers: ['lichess'],
    })
  })

  it('treats anything else as no accounts here', () => {
    expect(accountStateOf(503, { error: 'not running' })).toEqual({ phase: 'unavailable' })
    expect(accountStateOf(200, null)).toEqual({ phase: 'unavailable' })
    expect(accountStateOf(200, { account: { id: 'x' }, providers: [] })).toEqual({ phase: 'unavailable' })
    // The server from before accounts answered without providers; the page loaded before a deploy may meet it.
    expect(accountStateOf(200, { account: null })).toEqual({ phase: 'unavailable' })
  })
})

describe('fetchAccount', () => {
  it('asks for this profile’s account', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ account: ACCOUNT, providers: PROVIDERS }),
    )
    expect(await fetchAccount(PROFILE, { fetch })).toMatchObject({ phase: 'signed-in', account: ACCOUNT })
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
  it('starts a sign-in, or adds a way in, for the profile', () => {
    expect(signInUrl('google', PROFILE)).toBe(`/api/auth/google/start?profile=${PROFILE}`)
    expect(signInUrl('lichess', PROFILE, { link: true })).toBe(
      `/api/auth/lichess/start?profile=${PROFILE}&link=1`,
    )
    expect(signInUrl('google', PROFILE, { via: 'reddit' })).toBe(
      `/api/auth/google/start?profile=${PROFILE}&via=reddit`,
    )
    expect(signInUrl('discord', PROFILE, { from: 'welcome' })).toBe(
      `/api/auth/discord/start?profile=${PROFILE}&return=welcome`,
    )
  })
})

describe('removeSignInMethod', () => {
  it('returns the account as it is now, and says when the server refuses', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ account: ACCOUNT }))
    expect(await removeSignInMethod(PROFILE, 'google', fetch)).toEqual(ACCOUNT)
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({ provider: 'google' })
    const refusing = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ error: 'last' }, { status: 409 }),
    )
    await expect(removeSignInMethod(PROFILE, 'discord', refusing)).rejects.toThrow(
      /Discord could not be removed/,
    )
  })
})

describe('signInMessage', () => {
  const signedIn: AccountState = {
    phase: 'signed-in',
    account: ACCOUNT,
    providers: [...PROVIDERS],
    cloudSave: true,
  }
  const signedOut: AccountState = { phase: 'signed-out', providers: [...PROVIDERS] }

  it('names the way the player signed in or added, only while signed in', () => {
    expect(signInMessage('signed-in', 'google', signedIn)).toBe('You are signed in with Google.')
    expect(signInMessage('linked', 'lichess', signedIn)).toBe('Lichess is now another way to sign in.')
    expect(signInMessage('taken', 'google', signedIn)).toMatch(/That Google account already signs in/)
    expect(signInMessage('has-one', 'google', signedIn)).toMatch(/You already sign in with a Google account/)
    expect(signInMessage('signed-in', 'google', signedOut)).toBeNull()
  })

  it('reports a cancelled sign-in only while signed out, and other failures either way', () => {
    expect(signInMessage('cancelled', 'discord', signedOut)).toMatch(/cancelled/)
    expect(signInMessage('cancelled', 'discord', signedIn)).toBeNull()
    expect(signInMessage('failed', 'lichess', signedIn)).toBe(
      'Lichess could not sign you in just now. Try again.',
    )
    expect(signInMessage('unavailable', 'google', signedOut)).toMatch(/Google is not available yet/)
  })

  it('says nothing without a known result and provider, or before the account is known', () => {
    expect(signInMessage(null, 'google', signedOut)).toBeNull()
    expect(signInMessage('forged', 'google', signedOut)).toBeNull()
    expect(signInMessage('toString', 'google', signedOut)).toBeNull()
    expect(signInMessage('failed', 'apple', signedOut)).toBeNull()
    expect(signInMessage('failed', null, signedOut)).toBeNull()
    expect(signInMessage('signed-in', 'google', { phase: 'loading' })).toBeNull()
  })
})

describe('accountMenu', () => {
  it('offers to sign in with the ways the server has, or names who is signed in', () => {
    expect(accountMenu({ phase: 'signed-out', providers: [...PROVIDERS] })).toEqual({
      signedIn: false,
      ways: 'Discord, Google or Lichess',
    })
    expect(accountMenu({ phase: 'signed-out', providers: ['discord', 'lichess'] })).toEqual({
      signedIn: false,
      ways: 'Discord or Lichess',
    })
    expect(accountMenu({ phase: 'signed-out', providers: ['lichess'] })).toEqual({
      signedIn: false,
      ways: 'Lichess',
    })
    expect(
      accountMenu({ phase: 'signed-in', account: ACCOUNT, providers: [...PROVIDERS], cloudSave: true }),
    ).toEqual({ signedIn: true, name: 'Asha' })
  })

  it('says nothing while the account is unknown, or when no way to sign in is on', () => {
    expect(accountMenu({ phase: 'loading' })).toBeNull()
    expect(accountMenu({ phase: 'unavailable' })).toBeNull()
    expect(accountMenu({ phase: 'signed-out', providers: [] })).toBeNull()
  })
})
