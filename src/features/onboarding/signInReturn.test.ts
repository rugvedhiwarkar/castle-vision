import { describe, expect, it } from 'vitest'
import type { AccountState } from '@/features/community/account'
import type { CloudStatus } from '@/features/cloud/controller'
import { NO_CLOUD_SAVE, NO_SAVE_YET, welcomeReturn, type WelcomeReturnInput } from './signInReturn'

const ASHA: AccountState = {
  phase: 'signed-in',
  account: {
    id: 'a'.repeat(32),
    name: 'Asha',
    avatarUrl: null,
    identities: [{ provider: 'lichess', name: 'Asha' }],
  },
  providers: ['discord', 'google', 'lichess'],
  cloudSave: true,
}
const READY: CloudStatus = { phase: 'ready', syncedAt: 1, problem: null }

const input = (patch: Partial<WelcomeReturnInput> = {}): WelcomeReturnInput => ({
  result: 'signed-in',
  provider: 'lichess',
  account: ASHA,
  cloud: READY,
  linked: true,
  welcomePending: false,
  ...patch,
})

describe('welcomeReturn', () => {
  it('reports nothing without a sign-in in the address', () => {
    expect(welcomeReturn(input({ result: null }))).toEqual({ kind: 'none' })
  })

  it('waits for the account, then for the save', () => {
    expect(welcomeReturn(input({ account: { phase: 'loading' } }))).toEqual({ kind: 'waiting' })
    expect(welcomeReturn(input({ cloud: { phase: 'off' }, linked: false }))).toEqual({ kind: 'waiting' })
    expect(welcomeReturn(input({ cloud: { phase: 'working', syncedAt: null } }))).toEqual({ kind: 'waiting' })
  })

  it('goes Home once the account’s save is here, the welcome done on the other device', () => {
    expect(welcomeReturn(input())).toEqual({ kind: 'home' })
    expect(welcomeReturn(input({ cloud: { phase: 'load-waiting', syncedAt: 1 } }))).toEqual({ kind: 'home' })
  })

  it('lets the welcome go on when the account had nothing saved, or this server keeps no saves', () => {
    expect(welcomeReturn(input({ welcomePending: true }))).toEqual({ kind: 'notice', text: NO_SAVE_YET })
    expect(welcomeReturn(input({ account: { ...ASHA, cloudSave: false } }))).toEqual({
      kind: 'notice',
      text: NO_CLOUD_SAVE,
    })
  })

  it('hands a choice or a refusal to the Account card', () => {
    expect(welcomeReturn(input({ cloud: { phase: 'choose' }, linked: false }))).toEqual({ kind: 'account' })
    expect(welcomeReturn(input({ cloud: { phase: 'taken', profileName: 'Ben' } }))).toEqual({
      kind: 'account',
    })
  })

  it('says when the save could not be fetched', () => {
    const offline: CloudStatus = { phase: 'ready', syncedAt: null, problem: 'too-large' }
    expect(welcomeReturn(input({ cloud: offline, linked: false }))).toEqual({ kind: 'problem' })
    expect(welcomeReturn(input({ linked: false }))).toEqual({ kind: 'problem' })
  })

  it('says how a sign-in that did not happen went', () => {
    const signedOut: AccountState = { phase: 'signed-out', providers: ['lichess'] }
    expect(welcomeReturn(input({ result: 'cancelled', account: signedOut }))).toEqual({
      kind: 'notice',
      text: 'Sign-in was cancelled. Nothing was saved.',
    })
    expect(welcomeReturn(input({ result: 'toString', account: signedOut }))).toEqual({ kind: 'none' })
    expect(welcomeReturn(input({ account: signedOut }))).toEqual({ kind: 'none' })
  })
})
