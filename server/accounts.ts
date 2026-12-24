import type { Database } from './env'
import { isProvider, PROVIDERS, type ProviderId, type ProviderUser } from './oauth'

/**
 * Castle Vision accounts (`migrations/0002_accounts.sql`): our own random id, and one identity per way in. Accounts are
 * never matched by name: we ask for no email, so only a way in already linked can open an account.
 */

/** A way in, as the account shows it. */
export interface Identity {
  provider: ProviderId
  name: string
}

/** An account, as the app shows it. */
export interface Account {
  id: string
  name: string
  avatarUrl: string | null
  /** In the order the app lists providers. */
  identities: Identity[]
}

/** Our account ids: 128 random bits as hex (`newAccountId` in env.ts), like the ones the migration made. */
export const ACCOUNT_ID = /^[0-9a-f]{32}$/

interface AccountRow {
  id: string
  name: string
  avatar_url: string | null
}

interface IdentityRow {
  provider: string
  name: string
}

export async function findAccount(db: Database, id: string): Promise<Account | null> {
  const row = await db
    .prepare('SELECT id, name, avatar_url FROM accounts WHERE id = ?1')
    .bind(id)
    .first<AccountRow>()
  if (!row) return null
  const { results } = await db
    .prepare('SELECT provider, name FROM identities WHERE account_id = ?1')
    .bind(id)
    .all<IdentityRow>()
  const identities = results
    .filter((identity): identity is IdentityRow & { provider: ProviderId } => isProvider(identity.provider))
    .toSorted((a, b) => PROVIDERS.indexOf(a.provider) - PROVIDERS.indexOf(b.provider))
  return { id: row.id, name: row.name, avatarUrl: row.avatar_url, identities }
}

/** The account this way in opens, if it is linked to one. */
export async function accountIdOf(
  db: Database,
  provider: ProviderId,
  userId: string,
): Promise<string | null> {
  const row = await db
    .prepare('SELECT account_id FROM identities WHERE provider = ?1 AND user_id = ?2')
    .bind(provider, userId)
    .first<{ account_id: string }>()
  return row?.account_id ?? null
}

/** A new account, opened by its first way in. */
export async function createAccount(
  db: Database,
  { id, provider, user, now }: { id: string; provider: ProviderId; user: ProviderUser; now: number },
): Promise<void> {
  await db.batch([
    db
      .prepare(
        'INSERT INTO accounts (id, name, avatar_url, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)',
      )
      .bind(id, user.name, user.avatarUrl, now),
    insertIdentity(db, id, provider, user, now),
  ])
}

/**
 * A sign-in with a linked way in: the account takes the name and picture that way goes by, so it looks the way the
 * player last signed in.
 */
export async function recordSignIn(
  db: Database,
  {
    accountId,
    provider,
    user,
    now,
  }: { accountId: string; provider: ProviderId; user: ProviderUser; now: number },
): Promise<void> {
  await db.batch([
    db
      .prepare('UPDATE accounts SET name = ?2, avatar_url = ?3, updated_at = ?4 WHERE id = ?1')
      .bind(accountId, user.name, user.avatarUrl, now),
    db
      .prepare('UPDATE identities SET name = ?3 WHERE provider = ?1 AND user_id = ?2')
      .bind(provider, user.id, user.name),
  ])
}

/**
 * Another way into an existing account, one per provider; false when the account already has that provider's. The
 * caller checks that it belongs to no other account.
 */
export async function linkIdentity(
  db: Database,
  {
    accountId,
    provider,
    user,
    now,
  }: { accountId: string; provider: ProviderId; user: ProviderUser; now: number },
): Promise<boolean> {
  const added = await db
    .prepare(
      `INSERT INTO identities (provider, user_id, account_id, name, created_at) SELECT ?1, ?2, ?3, ?4, ?5
       WHERE NOT EXISTS (SELECT 1 FROM identities WHERE account_id = ?3 AND provider = ?1) RETURNING provider`,
    )
    .bind(provider, user.id, accountId, user.name, now)
    .first()
  return added !== null
}

const insertIdentity = (
  db: Database,
  accountId: string,
  provider: ProviderId,
  user: ProviderUser,
  now: number,
) =>
  db
    .prepare(
      'INSERT INTO identities (provider, user_id, account_id, name, created_at) VALUES (?1, ?2, ?3, ?4, ?5)',
    )
    .bind(provider, user.id, accountId, user.name, now)

export type UnlinkResult = 'removed' | 'last' | 'missing'

/** Removes a way in; the last one stays, or the account could never be opened again. */
export async function unlinkIdentity(
  db: Database,
  accountId: string,
  provider: ProviderId,
): Promise<UnlinkResult> {
  const account = await findAccount(db, accountId)
  if (!account?.identities.some((identity) => identity.provider === provider)) return 'missing'
  // Checked by the deletion itself, so removing two ways at once cannot take both. An account from before one way per
  // provider may have two of the same, which go together.
  const { results } = await db
    .prepare(
      `DELETE FROM identities WHERE account_id = ?1 AND provider = ?2
       AND EXISTS (SELECT 1 FROM identities WHERE account_id = ?1 AND provider <> ?2) RETURNING provider`,
    )
    .bind(accountId, provider)
    .all()
  return results.length > 0 ? 'removed' : 'last'
}

/** Forgets an account entirely: everything the community keeps about it is in these two tables, for now. */
export async function deleteAccount(db: Database, id: string): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM identities WHERE account_id = ?1').bind(id),
    db.prepare('DELETE FROM accounts WHERE id = ?1').bind(id),
  ])
}
