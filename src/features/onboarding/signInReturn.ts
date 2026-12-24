import { signInMessage, type AccountState } from '@/features/community/account'
import type { CloudStatus } from '@/features/cloud/controller'

/**
 * Where the welcome's "Already have an account? Sign in" leads once the player is back
 * (docs/plans/accounts-and-cloud-save.md, "First sign-in, new devices and shared computers"). The sign-in result stays
 * in the address until the outcome is settled, since bringing a save to this device reloads the page on the way.
 */
export type WelcomeReturn =
  /** No sign-in to report: the welcome as usual. */
  | { kind: 'none' }
  /** A sign-in that did not happen, or one that leaves the welcome to go on; said above it. */
  | { kind: 'notice'; text: string }
  /** Signed in; the account's save is on its way to this profile. */
  | { kind: 'waiting' }
  /** The save is here: training carries on from Home, without the welcome's questions. */
  | { kind: 'home' }
  /** A choice or a refusal the Account card explains: this progress was another account's, or another profile has it. */
  | { kind: 'account' }
  /** The save could not be fetched: offline, or the account's save is from a newer version. */
  | { kind: 'problem' }

export interface WelcomeReturnInput {
  /** The address's `account` and `with`, as the server sent the player back. */
  result: string | null
  provider: string | null
  account: AccountState
  cloud: CloudStatus
  /** Whether this profile's sync is linked to the signed-in account. */
  linked: boolean
  /** Whether this profile has yet to finish, skip or outgrow the welcome; a save from another device has done so. */
  welcomePending: boolean
}

export const NO_SAVE_YET =
  'You are signed in. Your account has no saved progress yet, so from now on it saves this profile’s.'
export const NO_CLOUD_SAVE = 'You are signed in. Saving progress to your account is not available here yet.'

export function welcomeReturn({
  result,
  provider,
  account,
  cloud,
  linked,
  welcomePending,
}: WelcomeReturnInput): WelcomeReturn {
  if (result === null) return { kind: 'none' }
  if (account.phase === 'loading') return { kind: 'waiting' }
  if (result !== 'signed-in' || account.phase !== 'signed-in') {
    const text = signInMessage(result, provider, account)
    return text === null ? { kind: 'none' } : { kind: 'notice', text }
  }
  if (!account.cloudSave) return { kind: 'notice', text: NO_CLOUD_SAVE }
  switch (cloud.phase) {
    case 'choose':
    case 'taken':
      return { kind: 'account' }
    // Off until the sync has heard of the sign-in, a moment after the account loads.
    case 'off':
    case 'working':
      return { kind: 'waiting' }
    case 'ready':
    case 'load-waiting':
      if (!linked) return { kind: 'problem' }
      return welcomePending ? { kind: 'notice', text: NO_SAVE_YET } : { kind: 'home' }
  }
}
