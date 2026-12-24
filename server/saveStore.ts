import type { Bucket, Database, Deps } from './env'

/**
 * Where a signed-in player's cloud save is kept (docs/plans/accounts-and-cloud-save.md, Part 2): each part in its own
 * R2 object, and in D1 which object is current. Measured saves (step 2) are mostly games that rarely change and a few
 * kilobytes of entries that change daily, so a device sends only the parts that changed.
 */

/** A part's name: `entries`, or a record collection such as `games`. `meta` is the route that lists them. */
export const SAVE_PART = /^(?!meta$)[a-z][a-z0-9-]{0,31}$/

/** Room for the entries and every record collection the app may add, while no account can fill R2 with names. */
export const MAX_PARTS = 8

/** The owner's limit for one account's save, compressed (decision 4): about 20,000 analysed games. */
export const SAVE_LIMIT_BYTES = 50 * 1024 * 1024

export const DEVICES = ['phone', 'tablet', 'computer'] as const
export type Device = (typeof DEVICES)[number]

export interface SavePart {
  name: string
  /** The account's revision when this part was last written. */
  revision: number
  /** Compressed bytes. */
  size: number
  savedAt: number
  device: Device | null
}

export interface SaveMeta {
  /** Counts every write to the save; 0 before the first. */
  revision: number
  parts: SavePart[]
}

export interface SaveStorage {
  DB: Database
  SAVES: Bucket
}

const prefixOf = (accountId: string) => `saves/${accountId}/`

const isDevice = (value: unknown): value is Device => DEVICES.includes(value as Device)

interface SaveRow {
  revision: number
  last_write: string
}

interface PartRow {
  part: string
  revision: number
  size: number
  saved_at: number
  device: string | null
}

/** Reads the save's rows; always run in one batch, so that no other write lands between the two. */
const metaQueries = (db: Database, accountId: string) => [
  db.prepare('SELECT revision, last_write FROM saves WHERE account_id = ?1').bind(accountId),
  db
    .prepare(
      'SELECT part, revision, size, saved_at, device FROM save_parts WHERE account_id = ?1 ORDER BY part',
    )
    .bind(accountId),
]

/** The save as the answers to {@link metaQueries} describe it, and the write that set its revision. */
function metaOf(answers: readonly { results: unknown[] }[]): { meta: SaveMeta; lastWrite: string | null } {
  const [saves, parts] = answers
  const save = saves?.results[0] as SaveRow | undefined
  return {
    lastWrite: save?.last_write ?? null,
    meta: {
      revision: save?.revision ?? 0,
      parts: ((parts?.results ?? []) as PartRow[]).map((row) => ({
        name: row.part,
        revision: row.revision,
        size: row.size,
        savedAt: row.saved_at,
        device: isDevice(row.device) ? row.device : null,
      })),
    },
  }
}

export async function readMeta(db: Database, accountId: string): Promise<SaveMeta> {
  return metaOf(await db.batch(metaQueries(db, accountId))).meta
}

const currentObject = (db: Database, accountId: string, part: string) =>
  db
    .prepare('SELECT object_key, revision FROM save_parts WHERE account_id = ?1 AND part = ?2')
    .bind(accountId, part)
    .first<{ object_key: string; revision: number }>()

/**
 * A part's bytes and revision, or null if the save has no such part. A write that lands between reading the row and
 * the object deletes the object just found, so the read starts again from the row.
 */
export async function readPart(
  storage: SaveStorage,
  accountId: string,
  part: string,
  attemptsLeft = 3,
): Promise<{ revision: number; bytes: ArrayBuffer } | null> {
  if (attemptsLeft === 0) throw new Error(`The save's ${part} kept changing while it was read.`)
  const row = await currentObject(storage.DB, accountId, part)
  if (!row) return null
  const object = await storage.SAVES.get(row.object_key)
  if (object) return { revision: row.revision, bytes: await object.arrayBuffer() }
  return readPart(storage, accountId, part, attemptsLeft - 1)
}

export type WriteResult =
  | { kind: 'saved'; meta: SaveMeta }
  /** The save moved on since `baseRevision`: the device must merge the newer save first. */
  | { kind: 'stale'; meta: SaveMeta }
  | { kind: 'too-large'; meta: SaveMeta }
  | { kind: 'too-many-parts'; meta: SaveMeta }

export interface PartWrite {
  accountId: string
  part: string
  /** The save's revision this part was merged against. */
  baseRevision: number
  bytes: ArrayBuffer
  device: Device | null
}

/**
 * Stores one part, if the save is still at `baseRevision`. The bytes go to a new object first; one D1 transaction then
 * moves the revision on and points the part at it, only if no other write got there first. So two devices writing at
 * once never overwrite each other, and a write that fails half-way leaves the last good save in place. The same
 * transaction reads who won and the save as this write left it: read afterwards, both could be another device's.
 */
export async function writePart(storage: SaveStorage, deps: Deps, write: PartWrite): Promise<WriteResult> {
  const { DB: db, SAVES: bucket } = storage
  const { accountId, part, baseRevision, bytes, device } = write
  const meta = await readMeta(db, accountId)
  if (meta.revision !== baseRevision) return { kind: 'stale', meta }
  const others = meta.parts.filter((each) => each.name !== part)
  if (others.length === meta.parts.length && meta.parts.length >= MAX_PARTS)
    return { kind: 'too-many-parts', meta }
  const othersSize = others.reduce((total, each) => total + each.size, 0)
  if (othersSize + bytes.byteLength > SAVE_LIMIT_BYTES) return { kind: 'too-large', meta }

  const previous = await currentObject(db, accountId, part)
  const revision = baseRevision + 1
  const token = deps.randomToken()
  const key = `${prefixOf(accountId)}${part}/${revision}-${token}`
  const now = deps.now()
  await bucket.put(key, bytes, { httpMetadata: { contentType: 'application/gzip' } })
  const [, , ...answers] = await db.batch([
    baseRevision === 0
      ? db
          .prepare(
            `INSERT INTO saves (account_id, revision, last_write, updated_at) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT (account_id) DO NOTHING`,
          )
          .bind(accountId, revision, token, now)
      : db
          .prepare(
            `UPDATE saves SET revision = ?2, last_write = ?3, updated_at = ?4
             WHERE account_id = ?1 AND revision = ?5`,
          )
          .bind(accountId, revision, token, now, baseRevision),
    db
      .prepare(
        `INSERT INTO save_parts (account_id, part, revision, object_key, size, saved_at, device)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
         WHERE EXISTS (SELECT 1 FROM saves WHERE account_id = ?1 AND last_write = ?8)
         ON CONFLICT (account_id, part) DO UPDATE SET revision = excluded.revision,
           object_key = excluded.object_key, size = excluded.size, saved_at = excluded.saved_at,
           device = excluded.device`,
      )
      .bind(accountId, part, revision, key, bytes.byteLength, now, device, token),
    ...metaQueries(db, accountId),
  ])

  const after = metaOf(answers)
  if (after.lastWrite !== token) {
    await bucket.delete(key)
    return { kind: 'stale', meta: after.meta }
  }
  if (previous) await bucket.delete(previous.object_key)
  return { kind: 'saved', meta: after.meta }
}

/**
 * Removes every object under the account's prefix, abandoned ones from interrupted writes included. Each round lists
 * from the start again: what it deleted is gone, so no cursor is needed, and none can be thrown off by the deletions.
 */
async function deleteObjects(bucket: Bucket, accountId: string): Promise<void> {
  const page = await bucket.list({ prefix: prefixOf(accountId) })
  if (page.objects.length === 0) return
  await bucket.delete(page.objects.map((object) => object.key))
  await deleteObjects(bucket, accountId)
}

/**
 * Empties the save, the player's choice. The revision moves on rather than starting again at 0, so a device that last
 * saw revision 3 can never mistake a new save's revision 3 for the one it knows.
 */
export async function clearSave(storage: SaveStorage, deps: Deps, accountId: string): Promise<SaveMeta> {
  const { DB: db } = storage
  await db.batch([
    db.prepare('DELETE FROM save_parts WHERE account_id = ?1').bind(accountId),
    db
      .prepare(
        'UPDATE saves SET revision = revision + 1, last_write = ?2, updated_at = ?3 WHERE account_id = ?1',
      )
      .bind(accountId, deps.randomToken(), deps.now()),
  ])
  await deleteObjects(storage.SAVES, accountId)
  return readMeta(db, accountId)
}

/**
 * Deletes the save with its account: the objects first, so a failure part-way leaves rows that still find the account
 * to delete again, never objects nothing points to. Without a bucket (cloud save never set up) there are only rows.
 */
export async function forgetSave(db: Database, bucket: Bucket | undefined, accountId: string): Promise<void> {
  if (bucket) await deleteObjects(bucket, accountId)
  await db.batch([
    db.prepare('DELETE FROM save_parts WHERE account_id = ?1').bind(accountId),
    db.prepare('DELETE FROM saves WHERE account_id = ?1').bind(accountId),
  ])
}
