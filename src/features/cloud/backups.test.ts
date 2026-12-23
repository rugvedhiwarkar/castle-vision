import { describe, expect, it } from 'vitest'
import { BACKUP_FORMAT } from '@/lib/storage/profileData'
import { ENTRIES_PART } from '@/lib/storage/storageEvents'
import { PROFILE_DETAILS_KEY } from '@/features/profiles/details'
import type { SaveApi } from './api'
import { cloudSaveBackup } from './backups'
import { encodePart, type Item } from './format'

const item = (value: unknown): Item => ({ value: JSON.stringify(value), savedAt: 1 })

async function apiWith(parts: Record<string, Record<string, Item>>): Promise<SaveApi> {
  const bytes = new Map(
    await Promise.all(
      Object.entries(parts).map(
        async ([name, items]) => [name, (await encodePart(new Map(Object.entries(items)))).buffer] as const,
      ),
    ),
  )
  return {
    meta: async () => ({
      revision: 3,
      parts: Object.keys(parts).map((name) => ({ name, revision: 3 })),
      limit: 50_000_000,
    }),
    readPart: async (name) => bytes.get(name) ?? new ArrayBuffer(0),
    writePart: async () => null,
  }
}

const FALLBACK = { name: 'Player', color: 'blue', ratingGoal: null }

describe('the cloud save as a backup file', () => {
  it('holds every part, with the profile’s details from the save', async () => {
    const api = await apiWith({
      [ENTRIES_PART]: {
        'tactics.rating': item({ v: 1, data: 1350 }),
        [PROFILE_DETAILS_KEY]: item({ v: 1, data: { name: 'Ana', color: 'red', ratingGoal: 1600 } }),
      },
      games: { 'game-1': item({ id: 'game-1', pgn: '1. e4 e5' }) },
    })
    const backup = await cloudSaveBackup(api, FALLBACK, 1000)
    expect(backup).toMatchObject({
      format: BACKUP_FORMAT,
      exportedAt: 1000,
      profile: { name: 'Ana', color: 'red', ratingGoal: 1600 },
      keyValues: { 'tactics.rating': JSON.stringify({ v: 1, data: 1350 }) },
      records: { games: [['game-1', { id: 'game-1', pgn: '1. e4 e5' }]] },
    })
    expect(backup.keyValues).not.toHaveProperty(PROFILE_DETAILS_KEY)
  })

  it('names the profile from this device when the save has no details', async () => {
    const backup = await cloudSaveBackup(await apiWith({}), FALLBACK, 1000)
    expect(backup.profile).toEqual(FALLBACK)
    expect(backup.keyValues).toEqual({})
  })
})
