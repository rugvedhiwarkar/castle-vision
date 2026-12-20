import { describe, expect, it, vi } from 'vitest'
import { createAccountStore } from './accountStore'

const PROFILE = '0f8fad5b-d9cb-469f-a165-70867728950e'
const signedOut = { account: null, providers: ['discord', 'google'] }

describe('createAccountStore', () => {
  it('is loading until the server answers, then tells its listeners', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(signedOut))
    const store = createAccountStore(fetch)
    const listener = vi.fn<() => void>()
    store.subscribe(listener)
    expect(store.get(PROFILE)).toEqual({ phase: 'loading' })
    await store.load(PROFILE)
    expect(store.get(PROFILE)).toEqual({ phase: 'signed-out', providers: ['discord', 'google'] })
    expect(listener).toHaveBeenCalledOnce()
  })

  it('asks the server once per profile, however many places want the answer', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(signedOut))
    const store = createAccountStore(fetch)
    await Promise.all([store.load(PROFILE), store.load(PROFILE)])
    await store.load(PROFILE)
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('keeps a change made while the first answer was on its way', async () => {
    const answers: ((response: Response) => void)[] = []
    const fetch = vi.fn<typeof globalThis.fetch>(() => new Promise((answer) => answers.push(answer)))
    const store = createAccountStore(fetch)
    const loading = store.load(PROFILE)
    store.set(PROFILE, { phase: 'signed-out', providers: [] })
    answers[0]?.(Response.json({ ...signedOut, providers: ['lichess'] }))
    await loading
    expect(store.get(PROFILE)).toEqual({ phase: 'signed-out', providers: [] })
  })

  it('keeps each profile apart, and stops telling a listener that left', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(signedOut))
    const store = createAccountStore(fetch)
    const listener = vi.fn<() => void>()
    const leave = store.subscribe(listener)
    store.set('other', { phase: 'unavailable' })
    leave()
    await store.load(PROFILE)
    expect(listener).toHaveBeenCalledOnce()
    expect(store.get('other')).toEqual({ phase: 'unavailable' })
    expect(store.get(PROFILE).phase).toBe('signed-out')
  })
})
