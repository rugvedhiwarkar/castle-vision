import { z } from 'zod'
import { readJson, redirectUri, type OAuthProvider } from './oauth'

/**
 * Discord's OAuth2 sign-in, asking only for `identify`: the player's id, name and avatar. No email, no server list.
 */

const AUTHORIZE = 'https://discord.com/oauth2/authorize'
const API = 'https://discord.com/api/v10'

const tokenSchema = z.object({ access_token: z.string().min(1), token_type: z.string() })

const userSchema = z.object({
  id: z.string().regex(/^\d+$/),
  username: z.string(),
  global_name: z.string().nullable().optional(),
  avatar: z.string().nullable().optional(),
})

/** The player's avatar, or Discord's default one for accounts without their own. */
export function avatarUrl(id: string, avatar: string | null | undefined): string {
  if (avatar) return `https://cdn.discordapp.com/avatars/${id}/${avatar}.png?size=64`
  return `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png`
}

export function discord({
  clientId,
  clientSecret,
}: {
  clientId: string
  clientSecret: string
}): OAuthProvider {
  return {
    id: 'discord',
    authorizeUrl: ({ origin, state }) =>
      `${AUTHORIZE}?${new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        scope: 'identify',
        state,
        redirect_uri: redirectUri(origin, 'discord'),
      })}`,
    async signedInUser(fetchImpl, { origin, code }) {
      const token = await readJson(
        await fetchImpl(`${API}/oauth2/token`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            redirect_uri: redirectUri(origin, 'discord'),
            client_id: clientId,
            client_secret: clientSecret,
          }),
        }),
        (body) => tokenSchema.safeParse(body),
        'Discord refused the sign-in',
      )
      const user = await readJson(
        await fetchImpl(`${API}/users/@me`, { headers: { authorization: `Bearer ${token.access_token}` } }),
        (body) => userSchema.safeParse(body),
        'Discord did not say who signed in',
      )
      const { id, username, global_name: globalName, avatar } = user
      return { id, name: (globalName ?? username).slice(0, 64), avatarUrl: avatarUrl(id, avatar) }
    },
  }
}
