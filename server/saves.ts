import type { Account } from './accounts'
import { askingAccount } from './auth'
import type { Deps, Env } from './env'
import { json } from './http'
import {
  clearSave,
  DEVICES,
  readMeta,
  readPart,
  SAVE_LIMIT_BYTES,
  SAVE_PART,
  writePart,
  type Device,
  type SaveMeta,
  type SaveStorage,
} from './saveStore'

/**
 * The cloud save routes (docs/plans/accounts-and-cloud-save.md, Part 2): `GET /api/save/meta`, `GET` and `PUT
 * /api/save/<part>`, `DELETE /api/save`. Only the session of the profile asking reaches its account's save. Parts are
 * gzip-compressed JSON that the server stores as they come: the device compresses, merges and checks them.
 */

const GZIP = 'application/gzip'

const describe = (meta: SaveMeta) => ({ ...meta, limit: SAVE_LIMIT_BYTES })

type Saver = { account: Account; storage: SaveStorage }

/** The signed-in account and the save storage, or the answer that explains why there is none. */
async function saver(request: Request, env: Env, deps: Deps): Promise<Saver | Response> {
  const { SAVES } = env
  if (!SAVES) return json({ error: 'Cloud save is not set up on this server yet.' }, { status: 503 })
  const signedIn = await askingAccount(request, env, deps)
  if (!signedIn) return json({ error: 'Not signed in.' }, { status: 401 })
  return { account: signedIn.account, storage: { DB: env.DB, SAVES } }
}

const unknownPart = () => json({ error: 'There is no such part of a save.' }, { status: 404 })

/** GET /api/save/meta: the save's revision and its parts, cheap enough to ask at every start. */
export async function saveMeta(request: Request, env: Env, deps: Deps): Promise<Response> {
  const asking = await saver(request, env, deps)
  if (asking instanceof Response) return asking
  // The account id lets a device check, before it merges, that the save is the one it synced with last.
  return json({
    ...describe(await readMeta(asking.storage.DB, asking.account.id)),
    account: asking.account.id,
  })
}

/** GET /api/save/<part>: the part's compressed bytes; its ETag is the revision it was written at. */
export async function readSavePart(request: Request, env: Env, deps: Deps, part: string): Promise<Response> {
  if (!SAVE_PART.test(part)) return unknownPart()
  const asking = await saver(request, env, deps)
  if (asking instanceof Response) return asking
  const found = await readPart(asking.storage, asking.account.id, part)
  if (!found) return unknownPart()
  return new Response(found.bytes, {
    headers: { 'content-type': GZIP, 'cache-control': 'no-store', etag: `"${found.revision}"` },
  })
}

/** The revision in `If-Match`, quoted as an ETag or bare; the save's revision before any write is 0. */
function baseRevision(request: Request): number | null {
  const match = /^\s*"?(\d{1,15})"?\s*$/.exec(request.headers.get('if-match') ?? '')
  return match?.[1] === undefined ? null : Number(match[1])
}

const deviceOf = (request: Request): Device | null => {
  const value = request.headers.get('x-castle-device')
  return DEVICES.find((device) => device === value) ?? null
}

const isGzip = (bytes: ArrayBuffer) => {
  const head = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength))
  return head[0] === 0x1f && head[1] === 0x8b
}

/**
 * PUT /api/save/<part> with `If-Match: "<revision>"`, the save's revision the part was merged against. Refused with
 * 412 and the newer save's description when the save moved on, so two devices never overwrite each other blindly.
 */
export async function writeSavePart(request: Request, env: Env, deps: Deps, part: string): Promise<Response> {
  if (!SAVE_PART.test(part)) return unknownPart()
  const asking = await saver(request, env, deps)
  if (asking instanceof Response) return asking
  const base = baseRevision(request)
  if (base === null)
    return json({ error: 'Say which revision this part was merged against (If-Match).' }, { status: 428 })
  if (request.headers.get('content-type') !== GZIP)
    return json({ error: 'A part is sent gzip-compressed.' }, { status: 415 })
  // Checked before the body is read, so an oversized upload is turned away without being received.
  const declared = Number(request.headers.get('content-length') ?? Number.NaN)
  if (!Number.isSafeInteger(declared)) return json({ error: 'Say how large the part is.' }, { status: 411 })
  if (declared > SAVE_LIMIT_BYTES) return tooLarge(await readMeta(asking.storage.DB, asking.account.id))

  const bytes = await request.arrayBuffer()
  if (bytes.byteLength > SAVE_LIMIT_BYTES)
    return tooLarge(await readMeta(asking.storage.DB, asking.account.id))
  if (!isGzip(bytes)) return json({ error: 'A part is sent gzip-compressed.' }, { status: 400 })

  const result = await writePart(asking.storage, deps, {
    accountId: asking.account.id,
    part,
    baseRevision: base,
    bytes,
    device: deviceOf(request),
  })
  switch (result.kind) {
    case 'saved':
      return json(describe(result.meta))
    case 'stale':
      return json({ error: 'The save changed on another device.', ...describe(result.meta) }, { status: 412 })
    case 'too-large':
      return tooLarge(result.meta)
    case 'too-many-parts':
      return json(
        { error: 'A save has no room for another part.', ...describe(result.meta) },
        { status: 409 },
      )
  }
}

const tooLarge = (meta: SaveMeta) =>
  json({ error: 'The save would be larger than an account may keep.', ...describe(meta) }, { status: 413 })

/** DELETE /api/save: empties the account's save; the account, and every device's own copy, stay. */
export async function deleteSave(request: Request, env: Env, deps: Deps): Promise<Response> {
  const asking = await saver(request, env, deps)
  if (asking instanceof Response) return asking
  return json(describe(await clearSave(asking.storage, deps, asking.account.id)))
}
