import { deleteAccount } from './accounts'
import type { Database, Env } from './env'
import { forgetSave } from './saveStore'

/**
 * The two-year rule (docs/plans/accounts-and-cloud-save.md, decision 3): an account nobody has signed in to or saved
 * to for two years is deleted with its save. We hold no email, so no warning can be sent first; the privacy page says
 * so. Pages Functions have no schedule, so the rule runs a few accounts at a time whenever someone signs in.
 */

export const UNUSED_AFTER_MS = 2 * 365 * 24 * 60 * 60 * 1000
/** Enough to keep up with any number of players signing in, small enough never to slow a sign-in down. */
export const FORGET_AT_ONCE = 10

/** The accounts unused since `now` minus two years: no sign-in (which moves `updated_at` on) and no save since. */
export async function unusedAccounts(db: Database, now: number, limit = FORGET_AT_ONCE): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT accounts.id AS id FROM accounts LEFT JOIN saves ON saves.account_id = accounts.id
       WHERE max(accounts.updated_at, coalesce(saves.updated_at, 0)) < ?1 LIMIT ?2`,
    )
    .bind(now - UNUSED_AFTER_MS, limit)
    .all<{ id: string }>()
  return results.map(({ id }) => id)
}

/**
 * Deletes up to {@link FORGET_AT_ONCE} unused accounts, each save before its account, as deleting one by hand does. One
 * that fails is left for the next sign-in. Answers how many were deleted.
 */
export async function forgetUnusedAccounts(env: Env, now: number): Promise<number> {
  const ids = await unusedAccounts(env.DB, now)
  const done = await Promise.allSettled(
    ids.map(async (id) => {
      await forgetSave(env.DB, env.SAVES, id)
      await deleteAccount(env.DB, id)
    }),
  )
  return done.filter(({ status }) => status === 'fulfilled').length
}
