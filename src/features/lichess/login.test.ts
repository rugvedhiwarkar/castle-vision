import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { createPersistentStore, type KeyValueStorage } from '@/lib/storage/persistentStore'
import { completeLogin, isConnected, type LoginDeps } from './login'
import type { LichessAuth, PendingLogin } from './persistence'

const memoryStorage = (): KeyValueStorage => {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

function deps(pending: PendingLogin | null, fetchImpl: typeof fetch): LoginDeps {
  const storage = memoryStorage()
  const pendingStore = createPersistentStore({
    key: 'pending',
    cloud: true,
    version: 1,
    schema: z.custom<PendingLogin | null>(),
    fallback: null,
    storage: () => storage,
  })
  pendingStore.set(pending)
  const authStore = createPersistentStore({
    key: 'auth',
    cloud: true,
    version: 1,
    schema: z.custom<LichessAuth | null>(),
    fallback: null,
    storage: () => storage,
  })
  return {
    pending: pendingStore,
    auth: authStore,
    redirectUri: 'http://localhost/cb',
    now: () => 1_000,
    fetchImpl,
  }
}

const PENDING: PendingLogin = { verifier: 'v', state: 's', returnTo: '/openings/explorer' }

describe('completeLogin', () => {
  it('stores the token and username, then returns to where the player was', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (url) =>
      String(url).endsWith('/api/token')
        ? json({ token_type: 'Bearer', access_token: 'lio_t', expires_in: 60 })
        : json({ username: 'KingFan' }),
    )
    const d = deps(PENDING, fetchImpl)
    expect(await completeLogin(new URLSearchParams('code=c&state=s'), d)).toEqual({
      ok: true,
      returnTo: '/openings/explorer',
    })
    expect(d.auth.get()).toEqual({ token: 'lio_t', expiresAt: 61_000, username: 'KingFan' })
    expect(d.pending.get()).toBeNull()
  })

  it('rejects a mismatched state without calling Lichess', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
    const d = deps(PENDING, fetchImpl)
    const outcome = await completeLogin(new URLSearchParams('code=c&state=forged'), d)
    expect(outcome).toMatchObject({ ok: false, returnTo: '/openings/explorer' })
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(d.auth.get()).toBeNull()
  })

  it('explains a cancelled approval', async () => {
    const outcome = await completeLogin(
      new URLSearchParams('error=access_denied&state=s'),
      deps(PENDING, vi.fn<typeof fetch>()),
    )
    expect(outcome).toMatchObject({ ok: false, message: expect.stringContaining('cancelled') })
  })

  it('reports a failed exchange', async () => {
    const d = deps(PENDING, (async () => json({ error: 'invalid_grant' }, 400)) as typeof fetch)
    expect(await completeLogin(new URLSearchParams('code=c&state=s'), d)).toMatchObject({ ok: false })
    expect(d.auth.get()).toBeNull()
  })

  it('handles a callback with no login in progress', async () => {
    expect(
      await completeLogin(new URLSearchParams('code=c&state=s'), deps(null, vi.fn<typeof fetch>())),
    ).toMatchObject({
      ok: false,
      returnTo: '/',
    })
  })
})

describe('isConnected', () => {
  it('requires an unexpired token', () => {
    const auth: LichessAuth = { token: 't', expiresAt: 100, username: 'u' }
    expect(isConnected(auth, 99)).toBe(true)
    expect(isConnected(auth, 100)).toBe(false)
    expect(isConnected(null, 0)).toBe(false)
  })
})
