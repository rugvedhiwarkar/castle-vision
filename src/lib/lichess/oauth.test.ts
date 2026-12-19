import { describe, expect, it, vi } from 'vitest'
import {
  authorizeUrl,
  codeChallenge,
  exchangeCode,
  fetchUsername,
  LichessAuthError,
  parseCallback,
  randomToken,
  revokeToken,
} from './oauth'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const refused = async () => json({ error: 'invalid_grant' }, 400)

describe('PKCE', () => {
  it('derives the challenge from the verifier (RFC 7636 appendix B)', async () => {
    expect(await codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })

  it('makes URL-safe random tokens', () => {
    const token = randomToken(32, (array) => array.fill(251))
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(token).toHaveLength(43)
    expect(randomToken()).not.toBe(randomToken())
  })
})

describe('authorizeUrl', () => {
  it('builds the Lichess authorization request', () => {
    const url = new URL(
      authorizeUrl({
        clientId: 'castle-vision',
        redirectUri: 'http://localhost/cb',
        challenge: 'abc',
        state: 'xyz',
      }),
    )
    expect(url.origin + url.pathname).toBe('https://lichess.org/oauth')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'castle-vision',
      redirect_uri: 'http://localhost/cb',
      code_challenge_method: 'S256',
      code_challenge: 'abc',
      state: 'xyz',
    })
  })
})

describe('parseCallback', () => {
  it('reads codes, errors and nothing', () => {
    expect(parseCallback(new URLSearchParams('code=c1&state=s1'))).toEqual({
      kind: 'code',
      code: 'c1',
      state: 's1',
    })
    expect(parseCallback(new URLSearchParams('error=access_denied&state=s1'))).toEqual({
      kind: 'error',
      error: 'access_denied',
      description: '',
    })
    expect(parseCallback(new URLSearchParams(''))).toEqual({ kind: 'none' })
  })
})

describe('exchangeCode', () => {
  it('trades the code for a token that expires', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      json({ token_type: 'Bearer', access_token: 'lio_x', expires_in: 3600 }),
    )
    const token = await exchangeCode(
      { code: 'c', verifier: 'v', redirectUri: 'http://localhost/cb', clientId: 'castle-vision' },
      1_000,
      fetchImpl,
    )
    expect(token).toEqual({ token: 'lio_x', expiresAt: 1_000 + 3_600_000 })
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://lichess.org/api/token')
    expect(Object.fromEntries(init.body as URLSearchParams)).toMatchObject({
      grant_type: 'authorization_code',
      code: 'c',
      code_verifier: 'v',
    })
  })

  it('reports a refused exchange', async () => {
    await expect(
      exchangeCode({ code: 'c', verifier: 'v', redirectUri: 'r', clientId: 'k' }, 0, refused),
    ).rejects.toThrow(LichessAuthError)
  })
})

describe('account and revocation', () => {
  it('reads the username with the token', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json({ id: 'kingfan', username: 'KingFan' }))
    expect(await fetchUsername('tok', fetchImpl)).toBe('KingFan')
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(init.headers).toEqual({ Authorization: 'Bearer tok' })
  })

  it('ignores revocation failures', async () => {
    await expect(
      revokeToken('tok', async () => {
        throw new TypeError('offline')
      }),
    ).resolves.toBeUndefined()
  })
})
