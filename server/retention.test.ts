import { describe, expect, it } from 'vitest'
import { createAccount } from './accounts'
import type { Env } from './env'
import { forgetUnusedAccounts, UNUSED_AFTER_MS, unusedAccounts } from './retention'
import { memoryBucket } from './testing/bucket'
import { sqliteDb } from './testing/sqlite'

const NOW = 1_800_000_000_000
const DAY_MS = 24 * 60 * 60 * 1000

async function setup() {
  const { db, sqlite } = sqliteDb()
  const bucket = memoryBucket()
  const env: Env = { DB: db, SESSION_SECRET: 'a long random session secret', SAVES: bucket }
  const account = (id: string, signedInAt: number) =>
    createAccount(db, {
      id: id.repeat(32),
      provider: 'discord',
      user: { id, name: id, avatarUrl: null },
      now: signedInAt,
    })
  const saved = async (id: string, at: number) => {
    const accountId = id.repeat(32)
    const key = `saves/${accountId}/entries/1-x`
    await bucket.put(key, new Uint8Array([1]).buffer)
    sqlite
      .prepare('INSERT INTO saves (account_id, revision, last_write, updated_at) VALUES (?, 1, ?, ?)')
      .run(accountId, 'x', at)
    sqlite
      .prepare(
        'INSERT INTO save_parts (account_id, part, revision, object_key, size, saved_at) VALUES (?, ?, 1, ?, 1, ?)',
      )
      .run(accountId, 'entries', key, at)
  }
  return { env, sqlite, bucket, account, saved }
}

const old = NOW - UNUSED_AFTER_MS - DAY_MS

describe('the two-year rule', () => {
  it('deletes accounts unused for two years, with their saves, and keeps the rest', async () => {
    const { env, sqlite, bucket, account, saved } = await setup()
    await account('a', old) // gone quiet two years ago
    await account('b', NOW - 30 * DAY_MS) // signed in last month
    await account('c', old) // signed in long ago, but still saves
    await saved('c', NOW - DAY_MS)
    await account('d', old) // gone quiet, with a save as old
    await saved('d', old)

    expect((await unusedAccounts(env.DB, NOW)).toSorted()).toEqual(['a'.repeat(32), 'd'.repeat(32)])
    expect(await forgetUnusedAccounts(env, NOW)).toBe(2)

    const ids = (table: string, column: string) =>
      (sqlite.prepare(`SELECT ${column} AS id FROM ${table} ORDER BY 1`).all() as { id: string }[]).map(
        ({ id }) => id[0],
      )
    expect(ids('accounts', 'id')).toEqual(['b', 'c'])
    expect(ids('identities', 'account_id')).toEqual(['b', 'c'])
    expect(ids('saves', 'account_id')).toEqual(['c'])
    expect((await bucket.list({ prefix: 'saves/' })).objects.map(({ key }) => key[6])).toEqual(['c'])
    expect(await forgetUnusedAccounts(env, NOW)).toBe(0)
  })

  it('keeps an account until two full years have passed', async () => {
    const { env, account } = await setup()
    await account('e', NOW - UNUSED_AFTER_MS + DAY_MS)
    expect(await unusedAccounts(env.DB, NOW)).toEqual([])
  })
})
