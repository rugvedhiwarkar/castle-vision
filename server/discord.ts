import { z } from 'zod'

/**
 * Discord's OAuth2 sign-in, asking only for `identify`: the player's id, name and avatar. No email,
 * no server list. The access token is used once, to read who signed in, and never kept.
 */

const AUTHORIZE = 'https://discord.com/oauth2/authorize'
const API = 'https://discord.com/api/v10'

export const redirectUri = (origin: string): string => `${origin}/api/auth/discord/callback`

export function authorizeUrl(clientId: string, origin: string, state: string): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: 'identify',
    state,
    redirect_uri: redirectUri(origin),
  })
  return `${AUTHORIZE}?${params}`
}

const tokenSchema = z.object({ access_token: z.string().min(1), token_type: z.string() })

const userSchema = z.object({
  id: z.string().regex(/^\d+$/),
  username: z.string(),
  global_name: z.string().nullable().optional(),
  avatar: z.string().nullable().optional(),
})

export interface DiscordUser {
  id: string
  /** The display name, or the username when there is none. */
  name: string
  avatarUrl: string
}

/** The player's avatar, or Discord's default one for accounts without their own. */
export function avatarUrl(id: string, avatar: string | null | undefined): string {
  if (avatar) return `https://cdn.discordapp.com/avatars/${id}/${avatar}.png?size=64`
  return `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png`
}

export class DiscordError extends Error {
  override name = 'DiscordError'
}

/** Trades the code from the redirect for who signed in. */
export async function signedInUser(
  fetchImpl: typeof fetch,
  {
    clientId,
    clientSecret,
    origin,
    code,
  }: { clientId: string; clientSecret: string; origin: string; code: string },
): Promise<DiscordUser> {
  const tokenResponse = await fetchImpl(`${API}/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(origin),
      client_id: clientId,
      client_secret: clientSecret,
    }),
  })
  const token = tokenSchema.safeParse(await tokenResponse.json().catch(() => null))
  if (!tokenResponse.ok || !token.success)
    throw new DiscordError(`Discord refused the sign-in (${tokenResponse.status}).`)

  const userResponse = await fetchImpl(`${API}/users/@me`, {
    headers: { authorization: `Bearer ${token.data.access_token}` },
  })
  const user = userSchema.safeParse(await userResponse.json().catch(() => null))
  if (!userResponse.ok || !user.success)
    throw new DiscordError(`Discord did not say who signed in (${userResponse.status}).`)
  const { id, username, global_name: globalName, avatar } = user.data
  return { id, name: (globalName ?? username).slice(0, 64), avatarUrl: avatarUrl(id, avatar) }
}
