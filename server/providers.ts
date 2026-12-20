import { discord } from './discord'
import type { Env } from './env'
import { google } from './google'
import { lichess } from './lichess'
import { PROVIDERS, type OAuthProvider, type ProviderId } from './oauth'

/** The provider, once its secrets are set on this server; null for an unknown or unconfigured one. */
export function providerFor(id: string, env: Env): OAuthProvider | null {
  switch (id) {
    case 'discord':
      return env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET
        ? discord({ clientId: env.DISCORD_CLIENT_ID, clientSecret: env.DISCORD_CLIENT_SECRET })
        : null
    case 'google':
      return env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? google({ clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET })
        : null
    case 'lichess':
      // Lichess needs no registration and no secret.
      return lichess()
    default:
      return null
  }
}

/** The ways to sign in this server offers, in the order the app lists them. */
export const availableProviders = (env: Env): ProviderId[] =>
  PROVIDERS.filter((id) => providerFor(id, env) !== null)
