import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { createAccount } from './accounts'
import { currentAccount, deleteAccount } from './auth'
import { sessionCookie } from './cookies'
import type { Deps, Env } from './env'
import { MAX_PARTS, SAVE_LIMIT_BYTES, writePart, type SaveMeta } from './saveStore'
import { deleteSave, readSavePart, saveMeta, writeSavePart } from './saves'
import { signSession } from './session'
import { memoryBucket } from './testing/bucket'
import { sqliteDb } from './testing/sqlite'

const PROFILE = '0f8fad5b-d9cb-469f-a165-70867728950e'
const ORIGIN = 'https://castlevision.app'
const NOW = 1_800_000_000_000
const ASHA = 'a'.repeat(32)
const BEN = 'b'.repeat(32)

type Described = SaveMeta & { limit: number; error?: string; account?: string }

async function setup({ bucket = memoryBucket() }: { bucket?: ReturnType<typeof memoryBucket> } = {}) {
  const { db, sqlite } = sqliteDb()
  const env: Env = { DB: db, SESSION_SECRET: 'a long random session secret', SAVES: bucket }
  let tokens = 0
  let now = NOW
  const deps: Deps = {
    fetch: () => Promise.reject(new Error('no network in these tests')),
    now: () => now,
    randomToken: () => `token${(tokens += 1)}`,
    newAccountId: () => ASHA,
  }
  await Promise.all(
    [
      [ASHA, 'Asha'],
      [BEN, 'Ben'],
    ].map(([id = '', name = '']) =>
      createAccount(db, { id, provider: 'discord', user: { id: name, name, avatarUrl: null }, now }),
    ),
  )
  const sessions = {
    [ASHA]: await signSession(env.SESSION_SECRET, ASHA, NOW),
    [BEN]: await signSession(env.SESSION_SECRET, BEN, NOW),
  }
  /** A request from Asha's profile (or `account`'s), signed in unless `signedIn` is false. */
  const asking = (
    method: string,
    path: string,
    { account = ASHA, signedIn = true, headers = {}, body }: AskOptions = {},
  ) =>
    new Request(`${ORIGIN}${path}`, {
      method,
      headers: {
        'x-castle-profile': PROFILE,
        ...(signedIn
          ? { cookie: `${sessionCookie(PROFILE)}=${encodeURIComponent(sessions[account] ?? '')}` }
          : {}),
        ...headers,
      },
      ...(body === undefined ? {} : { body: new Uint8Array(body) }),
    })
  const put = (part: string, value: unknown, base: number | string, options: AskOptions = {}) => {
    const body = gzipSync(JSON.stringify(value))
    return writeSavePart(
      asking('PUT', `/api/save/${part}`, {
        ...options,
        headers: {
          'content-type': 'application/gzip',
          'content-length': String(body.byteLength),
          'if-match': typeof base === 'number' ? `"${base}"` : base,
          ...options.headers,
        },
        body,
      }),
      env,
      deps,
      part,
    )
  }
  const meta = async (account = ASHA) =>
    (await (await saveMeta(asking('GET', '/api/save/meta', { account }), env, deps)).json()) as Described
  const read = (part: string, account = ASHA) =>
    readSavePart(asking('GET', `/api/save/${part}`, { account }), env, deps, part)
  return {
    env,
    deps,
    sqlite,
    bucket,
    asking,
    put,
    meta,
    read,
    later: (ms: number) => void (now += ms),
  }
}

interface AskOptions {
  account?: typeof ASHA | typeof BEN
  signedIn?: boolean
  headers?: Record<string, string>
  body?: Uint8Array
}

const unzipJson = async (response: Response): Promise<unknown> => {
  const stream = new Blob([await response.arrayBuffer()])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
  return JSON.parse(await new Response(stream).text())
}

describe('the cloud save', () => {
  it('starts empty, at revision 0', async () => {
    const { meta } = await setup()
    expect(await meta()).toEqual({ revision: 0, parts: [], limit: SAVE_LIMIT_BYTES, account: ASHA })
  })

  it('keeps each part as sent and moves the revision on with every write', async () => {
    const { put, read, meta, later } = await setup()
    expect(
      (await put('entries', { preferences: 1 }, 0, { headers: { 'x-castle-device': 'phone' } })).status,
    ).toBe(200)
    later(1000)
    const saved = (await (await put('games', [{ id: 'g1' }], 1)).json()) as Described
    expect(saved.revision).toBe(2)
    expect(saved.parts).toEqual([
      { name: 'entries', revision: 1, size: expect.any(Number), savedAt: NOW, device: 'phone' },
      { name: 'games', revision: 2, size: expect.any(Number), savedAt: NOW + 1000, device: null },
    ])
    expect(await meta()).toEqual({ ...saved, account: ASHA })

    const games = await read('games')
    expect(games.headers.get('etag')).toBe('"2"')
    expect(games.headers.get('content-type')).toBe('application/gzip')
    expect(await unzipJson(games)).toEqual([{ id: 'g1' }])
    expect(await unzipJson(await read('entries'))).toEqual({ preferences: 1 })
  })

  it('replaces a part, keeping one object for it', async () => {
    const { put, read, bucket } = await setup()
    await put('entries', { version: 1 }, 0)
    await put('entries', { version: 2 }, 1)
    expect(await unzipJson(await read('entries'))).toEqual({ version: 2 })
    expect([...bucket.objects.keys()]).toEqual([expect.stringMatching(`^saves/${ASHA}/entries/2-`)])
  })

  it('refuses a write based on an older revision, and says where the save is now', async () => {
    const { put, read } = await setup()
    await put('entries', { from: 'laptop' }, 0)
    const response = await put('entries', { from: 'phone' }, 0)
    expect(response.status).toBe(412)
    expect(((await response.json()) as Described).revision).toBe(1)
    expect(await unzipJson(await read('entries'))).toEqual({ from: 'laptop' })
  })

  it('lets only one of two simultaneous writes win, and removes the loser’s object', async () => {
    const { env, deps, bucket, read } = await setup()
    const storage = { DB: env.DB, SAVES: bucket }
    // Both devices read revision 0 before either commits: the second object lands, then loses at the commit.
    const write = (from: string) =>
      writePart(storage, deps, {
        accountId: ASHA,
        part: 'entries',
        baseRevision: 0,
        bytes: new Uint8Array(gzipSync(JSON.stringify({ from }))).buffer,
        device: null,
      })
    const [laptop, phone] = await Promise.all([write('laptop'), write('phone')])
    expect([laptop.kind, phone.kind].toSorted()).toEqual(['saved', 'stale'])
    const winner = laptop.kind === 'saved' ? 'laptop' : 'phone'
    expect(await unzipJson(await read('entries'))).toEqual({ from: winner })
    expect(bucket.objects.size).toBe(1)
  })

  it('answers with the save as its own write left it, whatever another device writes right after', async () => {
    const { env, deps, bucket, read, meta } = await setup()
    const write = (DB: Env['DB'], part: string, baseRevision: number) =>
      writePart({ DB, SAVES: bucket }, deps, {
        accountId: ASHA,
        part,
        baseRevision,
        bytes: new Uint8Array(gzipSync(JSON.stringify({ part }))).buffer,
        device: null,
      })
    let games: string | undefined
    const interruptedDb: Env['DB'] = {
      ...env.DB,
      batch: async (statements) => {
        const answers = await env.DB.batch(statements)
        // The first batch only reads the save; the second is the write.
        if (statements.length > 2) games = (await write(env.DB, 'games', 1)).kind
        return answers
      },
    }
    const laptop = await write(interruptedDb, 'entries', 0)
    expect(games).toBe('saved')
    expect(laptop).toMatchObject({ kind: 'saved', meta: { revision: 1, parts: [{ name: 'entries' }] } })
    expect((await write(env.DB, 'games', laptop.meta.revision)).kind).toBe('stale')
    expect(await unzipJson(await read('entries'))).toEqual({ part: 'entries' })
    expect((await meta()).revision).toBe(2)
  })

  it('keeps each account’s save to itself', async () => {
    const { put, read, meta } = await setup()
    await put('entries', { player: 'Asha' }, 0)
    expect((await meta(BEN)).revision).toBe(0)
    expect((await read('entries', BEN)).status).toBe(404)
    await put('entries', { player: 'Ben' }, 0, { account: BEN })
    expect(await unzipJson(await read('entries'))).toEqual({ player: 'Asha' })
  })

  it('answers only a signed-in profile', async () => {
    const { env, deps, asking, put } = await setup()
    expect((await saveMeta(asking('GET', '/api/save/meta', { signedIn: false }), env, deps)).status).toBe(401)
    expect((await put('entries', {}, 0, { signedIn: false })).status).toBe(401)
    expect((await deleteSave(asking('DELETE', '/api/save', { signedIn: false }), env, deps)).status).toBe(401)
  })

  it('is unavailable until the bucket is set up, while signing in still works', async () => {
    const { env, deps, asking } = await setup()
    const withoutBucket = { ...env, SAVES: undefined }
    expect((await saveMeta(asking('GET', '/api/save/meta'), withoutBucket, deps)).status).toBe(503)
    const me = (await (await currentAccount(asking('GET', '/api/me'), withoutBucket, deps)).json()) as {
      cloudSave: boolean
    }
    expect(me.cloudSave).toBe(false)
    expect(
      ((await (await currentAccount(asking('GET', '/api/me'), env, deps)).json()) as { cloudSave: boolean })
        .cloudSave,
    ).toBe(true)
  })

  it('turns away malformed writes before storing anything', async () => {
    const { put, asking, env, deps, bucket } = await setup()
    expect((await put('meta', {}, 0)).status).toBe(404)
    expect((await put('Games', {}, 0)).status).toBe(404)
    expect((await put('entries', {}, 'soon')).status).toBe(428)
    expect((await put('entries', {}, 0, { headers: { 'content-type': 'application/json' } })).status).toBe(
      415,
    )
    const plain = new TextEncoder().encode('{"not":"gzip"}')
    const notGzip = asking('PUT', '/api/save/entries', {
      headers: {
        'content-type': 'application/gzip',
        'content-length': String(plain.byteLength),
        'if-match': '"0"',
      },
      body: plain,
    })
    expect((await writeSavePart(notGzip, env, deps, 'entries')).status).toBe(400)
    expect(bucket.objects.size).toBe(0)
  })

  it('refuses a save over the limit, counting the parts already stored', async () => {
    const { put, env, deps, bucket } = await setup()
    expect(
      (await put('games', {}, 0, { headers: { 'content-length': String(SAVE_LIMIT_BYTES + 1) } })).status,
    ).toBe(413)
    await put('entries', { small: true }, 0)
    const almost = new Uint8Array(SAVE_LIMIT_BYTES)
    almost.set([0x1f, 0x8b])
    const result = await writePart({ DB: env.DB, SAVES: bucket }, deps, {
      accountId: ASHA,
      part: 'games',
      baseRevision: 1,
      bytes: almost.buffer,
      device: null,
    })
    expect(result.kind).toBe('too-large')
    expect(bucket.objects.size).toBe(1)
  })

  it('has room for a fixed number of parts', async () => {
    const { put } = await setup()
    for (let index = 0; index < MAX_PARTS; index += 1)
      // oxlint-disable-next-line no-await-in-loop -- each write is based on the revision the last one made
      expect((await put(`part-${index}`, {}, index)).status).toBe(200)
    expect((await put('one-more', {}, MAX_PARTS)).status).toBe(409)
    expect((await put('part-0', { again: true }, MAX_PARTS)).status).toBe(200)
  })

  it('empties the save without ever reusing a revision', async () => {
    const { put, env, deps, asking, bucket, meta, read } = await setup()
    await put('entries', {}, 0)
    await put('games', [], 1)
    const emptied = (await (await deleteSave(asking('DELETE', '/api/save'), env, deps)).json()) as Described
    expect(emptied).toEqual({ revision: 3, parts: [], limit: SAVE_LIMIT_BYTES })
    expect(bucket.objects.size).toBe(0)
    expect((await read('entries')).status).toBe(404)
    expect((await put('entries', {}, 2)).status).toBe(412)
    expect((await put('entries', {}, 3)).status).toBe(200)
    expect((await meta()).revision).toBe(4)
  })

  it('is deleted with the account, objects and rows, however many objects there are', async () => {
    const bucket = memoryBucket({ pageSize: 2 })
    const { put, env, deps, asking, sqlite } = await setup({ bucket })
    // oxlint-disable-next-line no-await-in-loop -- each write is based on the revision the last one made
    for (let index = 0; index < 5; index += 1) await put(`part-${index}`, {}, index)
    // An object a crashed write left behind is deleted too.
    bucket.objects.set(`saves/${ASHA}/entries/9-abandoned`, new ArrayBuffer(2))
    await put('entries', { player: 'Ben' }, 0, { account: BEN })
    expect((await deleteAccount(asking('DELETE', '/api/me'), env, deps)).status).toBe(200)
    expect([...bucket.objects.keys()]).toEqual([expect.stringMatching(`^saves/${BEN}/`)])
    const rows = (table: string) =>
      (sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE account_id = ?`).get(ASHA) as { n: number }).n
    expect(rows('saves') + rows('save_parts')).toBe(0)
  })
})
