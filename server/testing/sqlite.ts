import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { Database, Statement } from '../env'

/**
 * Cloudflare D1, played by Node's own SQLite (the engine D1 runs on), with the real `migrations/` applied: the
 * server's SQL and the migrations are tested as they run in production.
 */

const MIGRATIONS = new URL('../../migrations/', import.meta.url)

/** The migration files in the order Wrangler applies them, up to and including `through` when given. */
export function migrationFiles(through?: string): string[] {
  const files = readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith('.sql'))
    .toSorted()
  return through === undefined ? files : files.slice(0, files.indexOf(through) + 1)
}

export interface TestDatabase {
  db: Database
  /** The SQLite connection itself, for setting up and inspecting rows. */
  sqlite: DatabaseSync
  migrate: (files: readonly string[]) => void
}

/** D1 binds `undefined` as NULL; SQLite refuses it. */
const sqlValue = (value: unknown): SQLInputValue => (value === undefined ? null : (value as SQLInputValue))

export function sqliteDb(migrations: readonly string[] = migrationFiles()): TestDatabase {
  const sqlite = new DatabaseSync(':memory:')
  const migrate = (files: readonly string[]) => {
    for (const file of files) sqlite.exec(readFileSync(new URL(file, MIGRATIONS), 'utf8'))
  }
  migrate(migrations)

  const statement = (query: string, values: unknown[] = []): Statement & { execute: () => unknown[] } => {
    const prepared = () => sqlite.prepare(query)
    const params = () => values.map(sqlValue)
    return {
      bind: (...bound) => statement(query, bound),
      first: async <T>() => (prepared().get(...params()) ?? null) as T | null,
      all: async <T>() => ({ results: prepared().all(...params()) as T[] }),
      run: async () => prepared().run(...params()),
      execute: () => prepared().all(...params()),
    }
  }

  const db: Database = {
    prepare: (query) => statement(query),
    batch: async (statements) => {
      sqlite.exec('BEGIN')
      try {
        const answers = statements.map((each) => ({
          results: (each as ReturnType<typeof statement>).execute(),
        }))
        sqlite.exec('COMMIT')
        return answers
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
  }
  return { db, sqlite, migrate }
}
