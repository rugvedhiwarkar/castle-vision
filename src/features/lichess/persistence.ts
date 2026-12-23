import { z } from 'zod'
import { createPersistentStore, type KeyValueStorage } from '@/lib/storage/persistentStore'

export interface LichessAuth {
  token: string
  /** Epoch milliseconds. */
  expiresAt: number
  username: string
}

const authSchema = z
  .object({
    token: z.string().min(1),
    expiresAt: z.number().int().nonnegative(),
    username: z.string().min(1),
  })
  .nullable() satisfies z.ZodType<LichessAuth | null>

/** The Lichess connection. The token only grants reading public data (no scopes). */
export const lichessAuthStore = createPersistentStore({
  key: 'lichess.auth',
  cloud: false,
  version: 1,
  schema: authSchema,
  fallback: null,
})

export interface PendingLogin {
  verifier: string
  state: string
  /** Where to return once connected. */
  returnTo: string
}

const pendingSchema = z
  .object({ verifier: z.string().min(1), state: z.string().min(1), returnTo: z.string().startsWith('/') })
  .nullable() satisfies z.ZodType<PendingLogin | null>

const sessionStorageOrNone = (): KeyValueStorage | undefined => {
  try {
    return globalThis.sessionStorage
  } catch {
    return undefined
  }
}

/** A login in progress, kept for this tab only, as the OAuth spec recommends for the verifier. */
export const pendingLoginStore = createPersistentStore({
  key: 'lichess.pendingLogin',
  cloud: false,
  version: 1,
  schema: pendingSchema,
  fallback: null,
  storage: sessionStorageOrNone,
})
