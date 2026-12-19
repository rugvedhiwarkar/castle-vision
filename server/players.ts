import type { Database } from './env'

/** A community account, as the app shows it. */
export interface Player {
  id: string
  name: string
  avatarUrl: string
}

interface PlayerRow {
  id: string
  name: string
  avatar_url: string
  created_at: number
}

/** A player as stored: with when the account was created, which a later sign-in leaves alone. */
export interface StoredPlayer {
  player: Player
  createdAt: number
}

/** Adds a player on first sign-in; refreshes their name and avatar on later ones. */
export async function savePlayer(db: Database, player: Player, now: number): Promise<void> {
  await db
    .prepare(
      `INSERT INTO players (id, name, avatar_url, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, avatar_url = excluded.avatar_url, updated_at = excluded.updated_at`,
    )
    .bind(player.id, player.name, player.avatarUrl, now)
    .run()
}

export async function findPlayer(db: Database, id: string): Promise<StoredPlayer | null> {
  const row = await db
    .prepare('SELECT id, name, avatar_url, created_at FROM players WHERE id = ?1')
    .bind(id)
    .first<PlayerRow>()
  return row
    ? { player: { id: row.id, name: row.name, avatarUrl: row.avatar_url }, createdAt: row.created_at }
    : null
}

/** Forgets a player entirely: everything the community keeps about them is in this row, for now. */
export async function deletePlayer(db: Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM players WHERE id = ?1').bind(id).run()
}
