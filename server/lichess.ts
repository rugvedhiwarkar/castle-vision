import { z } from 'zod'
import { readJson, redirectUri, type OAuthProvider } from './oauth'

/**
 * Lichess sign-in: OAuth with PKCE and no scopes, which lets us read only the player's id and username. Lichess needs
 * no registration and no secret; `client_id` names the app, as for the app's own Lichess connection. The token is
 * revoked as soon as it has said who signed in, so it never outlives the sign-in.
 */

const LICHESS = 'https://lichess.org'
const CLIENT_ID = 'castle-vision'

const tokenSchema = z.object({ access_token: z.string().min(1) })
const accountSchema = z.object({ id: z.string().min(1), username: z.string().min(1) })

export function lichess(): OAuthProvider {
  return {
    id: 'lichess',
    authorizeUrl: ({ origin, state, codeChallenge }) =>
      `${LICHESS}/oauth?${new URLSearchParams({
        response_type: 'code',
        client_id: CLIENT_ID,
        redirect_uri: redirectUri(origin, 'lichess'),
        code_challenge_method: 'S256',
        code_challenge: codeChallenge,
        state,
      })}`,
    async signedInUser(fetchImpl, { origin, code, codeVerifier }) {
      const token = await readJson(
        await fetchImpl(`${LICHESS}/api/token`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            code_verifier: codeVerifier,
            redirect_uri: redirectUri(origin, 'lichess'),
            client_id: CLIENT_ID,
          }),
        }),
        (body) => tokenSchema.safeParse(body),
        'Lichess refused the sign-in',
      )
      const authorization = { authorization: `Bearer ${token.access_token}` }
      try {
        const account = await readJson(
          await fetchImpl(`${LICHESS}/api/account`, { headers: authorization }),
          (body) => accountSchema.safeParse(body),
          'Lichess did not say who signed in',
        )
        return { id: account.id, name: account.username.slice(0, 64), avatarUrl: null }
      } finally {
        // The token has done its one job; an unrevoked one would expire on its own anyway.
        await fetchImpl(`${LICHESS}/api/token`, { method: 'DELETE', headers: authorization }).catch(
          () => undefined,
        )
      }
    },
  }
}
