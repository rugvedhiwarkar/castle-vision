import { z } from 'zod'
import { readJson, redirectUri, type OAuthProvider } from './oauth'

/**
 * Google sign-in: OpenID Connect with the scopes `openid profile` only, which give an id, a name and a picture, and no
 * email. PKCE as well as the client secret, as Google recommends. Who signed in comes from the userinfo endpoint,
 * asked with the access token straight from Google, so no id token needs checking.
 */

const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN = 'https://oauth2.googleapis.com/token'
const USERINFO = 'https://openidconnect.googleapis.com/v1/userinfo'

const tokenSchema = z.object({ access_token: z.string().min(1) })
const userSchema = z.object({
  sub: z.string().min(1),
  name: z.string().optional(),
  given_name: z.string().optional(),
  picture: z.url().optional(),
})

export function google({
  clientId,
  clientSecret,
}: {
  clientId: string
  clientSecret: string
}): OAuthProvider {
  return {
    id: 'google',
    authorizeUrl: ({ origin, state, codeChallenge }) =>
      `${AUTHORIZE}?${new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        scope: 'openid profile',
        redirect_uri: redirectUri(origin, 'google'),
        code_challenge_method: 'S256',
        code_challenge: codeChallenge,
        state,
        // A shared computer may be signed in to someone else's Google account.
        prompt: 'select_account',
      })}`,
    async signedInUser(fetchImpl, { origin, code, codeVerifier }) {
      const token = await readJson(
        await fetchImpl(TOKEN, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            code_verifier: codeVerifier,
            redirect_uri: redirectUri(origin, 'google'),
            client_id: clientId,
            client_secret: clientSecret,
          }),
        }),
        (body) => tokenSchema.safeParse(body),
        'Google refused the sign-in',
      )
      const user = await readJson(
        await fetchImpl(USERINFO, { headers: { authorization: `Bearer ${token.access_token}` } }),
        (body) => userSchema.safeParse(body),
        'Google did not say who signed in',
      )
      const name = (user.name ?? user.given_name ?? '').trim() || 'Google player'
      return { id: user.sub, name: name.slice(0, 64), avatarUrl: user.picture ?? null }
    },
  }
}
