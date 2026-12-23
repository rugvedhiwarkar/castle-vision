import { z } from 'zod'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import { DEFAULT_PROFILE_ID } from '@/lib/storage/names'
import { AVATAR_IDS } from './avatars'
import { LEVEL_BAND_IDS, LEVEL_RATING, LEVEL_SOURCES } from './level'
import { AVATAR_COLORS, NAME_MAX_LENGTH, RATING_GOAL, type ProfilesState } from './model'

const colorIds = AVATAR_COLORS.map((entry) => entry.id) as [
  (typeof AVATAR_COLORS)[number]['id'],
  ...(typeof AVATAR_COLORS)[number]['id'][],
]

export const levelSchema = z.object({
  band: z.enum(LEVEL_BAND_IDS),
  rating: z.number().int().min(LEVEL_RATING.min).max(LEVEL_RATING.max),
  // Levels saved before sources were kept have none, as if chosen by band.
  source: z.enum(LEVEL_SOURCES).optional().catch(undefined),
})

export const avatarSchema = z.enum(AVATAR_IDS).nullable()

const profileSchema = z.object({
  // Ids name storage namespaces, so they are kept to safe characters.
  id: z.string().regex(/^[\w-]{1,64}$/),
  name: z.string().min(1).max(NAME_MAX_LENGTH),
  color: z.enum(colorIds).catch('blue'),
  // Profiles saved before pictures have none. No new version for it: an older app would drop a list it can't read.
  avatar: avatarSchema.catch(null),
  ratingGoal: z.number().int().min(RATING_GOAL.min).max(RATING_GOAL.max).nullable().catch(null),
  level: levelSchema.nullable().catch(null),
  createdAt: z.number().int().nonnegative(),
})

/**
 * What the cloud save carries of a profile: everything but its id and when it was made on this device. A picture that
 * is missing or unknown (saved by an older or newer app) is left out, so the device keeps its own.
 */
export const profileDetailsSchema = profileSchema
  .pick({ name: true, color: true, ratingGoal: true, level: true })
  .extend({ avatar: avatarSchema.optional().catch(undefined) })

const stateSchema = z.object({
  active: z.string().regex(/^[\w-]{1,64}$/),
  profiles: z.array(profileSchema),
}) satisfies z.ZodType<ProfilesState>

/** Version 2 added each profile's level, unknown for profiles made before. */
export const migrateProfiles = (data: unknown, fromVersion: number): unknown =>
  fromVersion === 1 ? withUnknownLevels(data) : undefined

function withUnknownLevels(data: unknown): unknown {
  if (typeof data !== 'object' || data === null || !('profiles' in data) || !Array.isArray(data.profiles)) {
    return data
  }
  return {
    ...data,
    profiles: data.profiles.map((profile: unknown) =>
      typeof profile === 'object' && profile !== null ? { level: null, ...profile } : profile,
    ),
  }
}

/**
 * The device's profiles and which one is active, shared by every profile. Its storage key
 * is read directly at startup (names.ts) to pick the active profile's namespace.
 */
export const profilesStore = createPersistentStore({
  key: 'profiles',
  cloud: false,
  scope: 'device',
  version: 2,
  schema: stateSchema,
  migrate: migrateProfiles,
  fallback: { active: DEFAULT_PROFILE_ID, profiles: [] },
})
