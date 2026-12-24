import { DEFAULT_PROFILE_ID } from '@/lib/storage/names'
import type { AvatarId } from './avatars'
import type { Level } from './level'

/**
 * Profiles let several people share one device: each has its own progress, games and
 * settings, kept in its own storage namespace. The list itself is device-wide.
 */

/** Avatar backgrounds; the initial on top is white and large, which all of these carry. */
export const AVATAR_COLORS = [
  { id: 'blue', color: '#2f6fde' },
  { id: 'green', color: '#2e7d4f' },
  { id: 'purple', color: '#7c4dce' },
  { id: 'red', color: '#c23d3d' },
  { id: 'orange', color: '#b8601a' },
  { id: 'teal', color: '#1f7f80' },
  { id: 'pink', color: '#b83b78' },
  { id: 'slate', color: '#4b5563' },
] as const

export type AvatarColorId = (typeof AVATAR_COLORS)[number]['id']

export const avatarColor = (id: AvatarColorId): string =>
  AVATAR_COLORS.find((entry) => entry.id === id)?.color ?? AVATAR_COLORS[0].color

export const NAME_MAX_LENGTH = 40

/** A sensible range for a rating goal. */
export const RATING_GOAL = { min: 400, max: 3000 } as const

export interface Profile {
  id: string
  name: string
  color: AvatarColorId
  /** The picture they chose, or null for their initial on their colour. */
  avatar: AvatarId | null
  /** The rating the player is working towards, if they set one. */
  ratingGoal: number | null
  /** Where the player is now, which tunes puzzles, Maia, plans and suggestions; unknown until they say. */
  level: Level | null
  createdAt: number
}

/** What a profile looks like beside its name. */
export type ProfileLook = Pick<Profile, 'color' | 'avatar'>

/** What describes the player, on any device: everything but the profile's id and when it was made on this one. */
export type ProfileDetails = Omit<Profile, 'id' | 'createdAt'>

export const detailsOf = ({ name, color, avatar, ratingGoal, level }: Profile): ProfileDetails => ({
  name,
  color,
  avatar,
  ratingGoal,
  level,
})

export interface ProfilesState {
  active: string
  profiles: Profile[]
}

export const DEFAULT_PROFILE: Profile = {
  id: DEFAULT_PROFILE_ID,
  name: 'Player',
  color: 'blue',
  avatar: null,
  ratingGoal: null,
  level: null,
  createdAt: 0,
}

/** The profiles, never empty: a device that never added one has the default profile. */
export const profilesOf = (state: ProfilesState): Profile[] =>
  state.profiles.length > 0 ? state.profiles : [DEFAULT_PROFILE]

export function activeProfile(state: ProfilesState): Profile {
  const profiles = profilesOf(state)
  return profiles.find((profile) => profile.id === state.active) ?? profiles[0] ?? DEFAULT_PROFILE
}

/** The first letter of the name, for the avatar. */
export const initialOf = (name: string): string => [...name.trim()][0]?.toUpperCase() ?? '?'

const cleanName = (name: string): string => name.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX_LENGTH)

/** `name`, or `name 2`, `name 3`, … if another profile already uses it. */
export function uniqueName(state: ProfilesState, name: string, exceptId?: string): string {
  const base = cleanName(name) || 'Player'
  const taken = new Set(
    profilesOf(state)
      .filter((profile) => profile.id !== exceptId)
      .map((profile) => profile.name.toLowerCase()),
  )
  if (!taken.has(base.toLowerCase())) return base
  for (let n = 2; ; n += 1) {
    const candidate = `${base.slice(0, NAME_MAX_LENGTH - String(n).length - 1)} ${n}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
}

export interface NewProfile {
  name: string
  color: AvatarColorId
  avatar?: AvatarId | null
  ratingGoal?: number | null
  level?: Level | null
}

/** Adds a profile (without switching to it). */
export function addProfile(
  state: ProfilesState,
  input: NewProfile,
  deps: { id: string; now: number },
): ProfilesState {
  const profile: Profile = {
    id: deps.id,
    name: uniqueName(state, input.name),
    color: input.color,
    avatar: input.avatar ?? null,
    ratingGoal: input.ratingGoal ?? null,
    level: input.level ?? null,
    createdAt: deps.now,
  }
  return { ...state, profiles: [...profilesOf(state), profile] }
}

export function updateProfile(
  state: ProfilesState,
  id: string,
  patch: Partial<ProfileDetails>,
): ProfilesState {
  const profiles = profilesOf(state)
  const target = profiles.find((profile) => profile.id === id)
  if (!target) return state
  const updated: Profile = {
    ...target,
    ...patch,
    // Left as it is unless it changes: a name synced from the player's account may match another profile's.
    name:
      patch.name === undefined || patch.name === target.name
        ? target.name
        : uniqueName(state, patch.name, id),
  }
  return {
    ...state,
    profiles: profiles.map((profile) => (profile.id === id ? updated : profile)),
  }
}

export class ProfileRemovalError extends Error {
  override name = 'ProfileRemovalError'
}

/** Removes a profile from the list. The active one cannot be removed; switch away first. */
export function removeProfile(state: ProfilesState, id: string): ProfilesState {
  if (id === activeProfile(state).id) throw new ProfileRemovalError('The profile in use cannot be removed.')
  const profiles = profilesOf(state).filter((profile) => profile.id !== id)
  return { ...state, profiles }
}

/**
 * The list without the active profile, for removing it from a shared computer: the next profile takes over, or, if it
 * was the only one, a fresh profile with a new id (so nothing of the old one's storage is reused).
 */
export function withoutActive(state: ProfilesState, fresh: { id: string; now: number }): ProfilesState {
  const leaving = activeProfile(state).id
  const rest = profilesOf(state).filter((profile) => profile.id !== leaving)
  const next = rest[0]
  if (next) return { active: next.id, profiles: rest }
  return {
    active: fresh.id,
    profiles: [{ ...DEFAULT_PROFILE, id: fresh.id, createdAt: fresh.now }],
  }
}

export const withActive = (state: ProfilesState, id: string): ProfilesState =>
  profilesOf(state).some((profile) => profile.id === id) ? { ...state, active: id } : state
