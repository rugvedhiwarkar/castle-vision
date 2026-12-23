import { z } from 'zod'

/** The cloud save routes on the account server (server/saves.ts), as the sync uses them. */

const partSchema = z.object({ name: z.string(), revision: z.number().int().nonnegative() })

const metaSchema = z.object({
  account: z.string().optional(),
  revision: z.number().int().nonnegative(),
  parts: z.array(partSchema),
  limit: z.number(),
})

export type SaveMeta = z.output<typeof metaSchema>

/** Why the sync could not talk to the save: no server or network, nobody signed in, or a save too large to keep. */
export type SaveApiFailure = 'unavailable' | 'signed-out' | 'too-large' | 'rejected'

export class SaveApiError extends Error {
  override name = 'SaveApiError'
  readonly reason: SaveApiFailure
  constructor(reason: SaveApiFailure) {
    super(`The cloud save is ${reason}.`)
    this.reason = reason
  }
}

export interface SaveApi {
  meta(): Promise<SaveMeta>
  readPart(part: string): Promise<ArrayBuffer>
  /** Null when the save moved on since `baseRevision`: the sync merges again. */
  writePart(part: string, bytes: Uint8Array<ArrayBuffer>, baseRevision: number): Promise<SaveMeta | null>
}

export interface SaveApiOptions {
  profileId: string
  device: 'phone' | 'tablet' | 'computer'
  fetch?: typeof fetch
}

async function metaOf(response: Response): Promise<SaveMeta> {
  const parsed = metaSchema.safeParse(await response.json().catch(() => null))
  if (!parsed.success) throw new SaveApiError('unavailable')
  return parsed.data
}

export function saveApi({ profileId, device, fetch: fetchImpl = fetch }: SaveApiOptions): SaveApi {
  const request = async (path: string, init: RequestInit = {}): Promise<Response> => {
    let response: Response
    try {
      response = await fetchImpl(path, {
        ...init,
        headers: { 'x-castle-profile': profileId, ...init.headers },
      })
    } catch {
      throw new SaveApiError('unavailable')
    }
    if (response.status === 401) throw new SaveApiError('signed-out')
    if (response.status === 413) throw new SaveApiError('too-large')
    return response
  }
  return {
    async meta() {
      const response = await request('/api/save/meta')
      if (!response.ok) throw new SaveApiError('unavailable')
      return metaOf(response)
    },
    async readPart(part) {
      const response = await request(`/api/save/${part}`)
      if (!response.ok) throw new SaveApiError('unavailable')
      return response.arrayBuffer()
    },
    async writePart(part, bytes, baseRevision) {
      const response = await request(`/api/save/${part}`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/gzip',
          'if-match': `"${baseRevision}"`,
          'x-castle-device': device,
        },
        body: bytes,
      })
      if (response.status === 412) return null
      if (response.status === 409) throw new SaveApiError('rejected')
      if (!response.ok) throw new SaveApiError('unavailable')
      return metaOf(response)
    },
  }
}

/** The kind of device this is, for the player's own list of where their save was written. */
export function deviceKind(
  nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator,
): SaveApiOptions['device'] {
  if (/iPad|Tablet/i.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1))
    return 'tablet'
  if (/Mobi|Android|iPhone/i.test(nav.userAgent)) return 'phone'
  return 'computer'
}
