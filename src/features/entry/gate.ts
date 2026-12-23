import type { AccountState } from '@/features/community/account'

/** Whether a page that needs an account opens. Pure, so every case can be tested. */

/** How long players who trained here before accounts were asked for have to make one. */
export const NOTICE_MS = 14 * 24 * 60 * 60 * 1000

export type GateAnswer =
  | 'open'
  /** Not known yet: the account server has not answered. */
  | 'waiting'
  | 'sign-in'
  /** Never signed in here, and the server cannot be reached to do it now. */
  | 'unreachable'

export interface GateInput {
  account: AccountState
  /** Someone has signed in on this device, and had not signed out when the app opened. */
  remembered: boolean
  /** Until when players from before stay in without an account; undefined while that is being worked out. */
  openUntil: number | undefined
  now: number
}

export function gateAnswer({ account, remembered, openUntil, now }: GateInput): GateAnswer {
  if (account.phase === 'signed-in' || remembered) return 'open'
  if (openUntil === undefined) return 'waiting'
  if (now < openUntil) return 'open'
  switch (account.phase) {
    case 'loading':
      return 'waiting'
    case 'unavailable':
      return 'unreachable'
    case 'signed-out':
      // A server with no way in set up cannot ask anyone to use one.
      return account.providers.length > 0 ? 'sign-in' : 'open'
  }
}

/** The profiles signed in on this device, after the server's answer for one of them. */
export function withAnswer(signedIn: readonly string[], profileId: string, state: AccountState): string[] {
  const others = signedIn.filter((id) => id !== profileId)
  if (state.phase === 'signed-in') return [...others, profileId]
  return state.phase === 'signed-out' ? others : [...signedIn]
}
