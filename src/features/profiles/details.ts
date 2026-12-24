import { activeProfile, detailsOf, profilesOf, type ProfileDetails, type ProfilesState } from './model'
import { profileDetailsSchema } from './persistence'

/**
 * The active profile's name, colour, picture, rating goal and level as one entry of its cloud save
 * (docs/plans/accounts-and-cloud-save.md, step 6). They live in the device's profile list, which never travels, so a
 * device signed in to an account would otherwise greet the player as "Player" and ask their level again.
 */

export const PROFILE_DETAILS_KEY = 'profile.details'

export const PROFILE_DETAILS_VERSION = 1

/** The entry's text, an envelope like every stored value's. */
export function profileDetailsText(state: ProfilesState): string {
  return JSON.stringify({ v: PROFILE_DETAILS_VERSION, data: detailsOf(activeProfile(state)) })
}

/** The details in an entry's text, without a picture if it holds none known here; null for text it cannot read. */
export function readProfileDetails(text: string): Partial<ProfileDetails> | null {
  let envelope: unknown
  try {
    envelope = JSON.parse(text)
  } catch {
    return null
  }
  if (
    typeof envelope !== 'object' ||
    envelope === null ||
    !('v' in envelope) ||
    envelope.v !== PROFILE_DETAILS_VERSION
  )
    return null
  const details = profileDetailsSchema.safeParse('data' in envelope ? envelope.data : undefined)
  if (!details.success) return null
  const { avatar, ...rest } = details.data
  return avatar === undefined ? rest : { ...rest, avatar }
}

/**
 * The profile list with another device's details on the active profile; unreadable text changes nothing. The name is
 * taken as it is, even if another profile here has it: made unique, it would sync back and rename the player everywhere.
 */
export function withProfileDetails(state: ProfilesState, text: string): ProfilesState {
  const details = readProfileDetails(text)
  if (!details) return state
  const updated = { ...activeProfile(state), ...details }
  return {
    ...state,
    profiles: profilesOf(state).map((profile) => (profile.id === updated.id ? updated : profile)),
  }
}
