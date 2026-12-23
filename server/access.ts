import { z } from 'zod'

/**
 * The owner's pages (the Stats page's `/api/owner/stats`) sit behind a Cloudflare Access policy that admits only the
 * owner. Access signs each request it lets through with a JWT (`Cf-Access-Jwt-Assertion`); checking it here as well
 * means a policy left off by mistake opens nothing. https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/
 */

export interface AccessConfig {
  /** The Zero Trust team's address, such as `castle-vision.cloudflareaccess.com`. */
  teamDomain: string
  /** The Access application's audience tag. */
  audience: string
}

const headerSchema = z.object({ alg: z.literal('RS256'), kid: z.string() })
const payloadSchema = z.object({
  aud: z.union([z.string(), z.array(z.string())]),
  iss: z.string(),
  exp: z.number(),
})
const certsSchema = z.object({ keys: z.array(z.looseObject({ kid: z.string() })) })

function decodeSegment(segment: string): Uint8Array<ArrayBuffer> {
  const base64 = segment.replaceAll('-', '+').replaceAll('_', '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

const jsonOf = (segment: string): unknown => JSON.parse(new TextDecoder().decode(decodeSegment(segment)))

/** Whether `token` is a current Access token for this application, signed by the team's keys. Never throws. */
export async function verifyAccessToken(
  token: string,
  { teamDomain, audience }: AccessConfig,
  { fetch: fetchImpl, now }: { fetch: typeof fetch; now: () => number },
): Promise<boolean> {
  try {
    const [head, body, signature, ...rest] = token.split('.')
    if (!head || !body || !signature || rest.length > 0) return false
    const header = headerSchema.parse(jsonOf(head))
    const payload = payloadSchema.parse(jsonOf(body))
    const audiences = typeof payload.aud === 'string' ? [payload.aud] : payload.aud
    if (payload.iss !== `https://${teamDomain}` || !audiences.includes(audience)) return false
    if (payload.exp * 1000 <= now()) return false

    const response = await fetchImpl(`https://${teamDomain}/cdn-cgi/access/certs`)
    const jwk = certsSchema.parse(await response.json()).keys.find((key) => key.kid === header.kid)
    if (!jwk) return false
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk as JsonWebKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    )
    return await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      decodeSegment(signature),
      new TextEncoder().encode(`${head}.${body}`),
    )
  } catch {
    return false
  }
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Whether the request comes from the owner: through Access on the live site, or on this computer's own server
 * (`npm run api`), which Cloudflare never routes outside traffic to.
 */
export async function isOwner(
  request: Request,
  config: AccessConfig | null,
  deps: { fetch: typeof fetch; now: () => number },
): Promise<boolean> {
  if (LOCAL_HOSTS.has(new URL(request.url).hostname)) return true
  const token = request.headers.get('cf-access-jwt-assertion')
  return config !== null && token !== null && verifyAccessToken(token, config, deps)
}
