import { describe, expect, it } from 'vitest'
import { base64url } from './env'
import { isOwner, verifyAccessToken } from './access'

const TEAM = 'castle-vision.cloudflareaccess.com'
const AUD = 'owner-stats-audience'
const NOW = 1_800_000_000_000

const keys = await crypto.subtle.generateKey(
  {
    name: 'RSASSA-PKCS1-v1_5',
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: 'SHA-256',
  },
  true,
  ['sign', 'verify'],
)
const publicJwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'key-1' }

const segment = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)))

async function token(payload: object, { kid = 'key-1', signWith = keys.privateKey } = {}) {
  const unsigned = `${segment({ alg: 'RS256', kid })}.${segment(payload)}`
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    signWith,
    new TextEncoder().encode(unsigned),
  )
  return `${unsigned}.${base64url(new Uint8Array(signature))}`
}

const good = { aud: [AUD], iss: `https://${TEAM}`, exp: NOW / 1000 + 600, email: 'owner@example.com' }

const deps = {
  now: () => NOW,
  fetch: (async (input: RequestInfo | URL) =>
    String(input) === `https://${TEAM}/cdn-cgi/access/certs`
      ? Response.json({ keys: [publicJwk] })
      : new Response(null, { status: 404 })) as typeof fetch,
}

const config = { teamDomain: TEAM, audience: AUD }

const live = (headers: Record<string, string> = {}) =>
  new Request('https://castlevision.app/api/owner/stats', { headers })

describe('verifyAccessToken', () => {
  it('accepts a current token for this application, signed by the team', async () => {
    expect(await verifyAccessToken(await token(good), config, deps)).toBe(true)
    expect(await verifyAccessToken(await token({ ...good, aud: AUD }), config, deps)).toBe(true)
  })

  it('refuses another application, another team, an expired token, an unknown key or a forged signature', async () => {
    const other = await crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign'],
    )
    const candidates = [
      await token({ ...good, aud: ['another-app'] }),
      await token({ ...good, iss: 'https://evil.cloudflareaccess.com' }),
      await token({ ...good, exp: NOW / 1000 - 1 }),
      await token(good, { kid: 'key-2' }),
      await token(good, { signWith: other.privateKey }),
      'not-a-token',
      'a.b.c',
    ]
    const verdicts = await Promise.all(
      candidates.map((candidate) => verifyAccessToken(candidate, config, deps)),
    )
    expect(verdicts).toEqual(candidates.map(() => false))
  })
})

describe('isOwner', () => {
  it('trusts this computer’s own server, and on the live site only a valid Access token', async () => {
    expect(await isOwner(new Request('http://localhost:8788/api/owner/stats'), null, deps)).toBe(true)
    expect(await isOwner(live(), config, deps)).toBe(false)
    expect(await isOwner(live({ 'cf-access-jwt-assertion': await token(good) }), config, deps)).toBe(true)
    expect(await isOwner(live({ 'cf-access-jwt-assertion': await token(good) }), null, deps)).toBe(false)
  })
})
