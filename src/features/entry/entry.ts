import { useSyncExternalStore } from 'react'
import { SIGN_IN_REQUIRED } from '@/app/buildConfig'
import type { AccountState } from '@/features/community/account'
import { accountStore, useAccount } from '@/features/community/accountStore'
import { profileHasProgress } from '@/features/onboarding/gate'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { profilesStore } from '@/features/profiles/persistence'
import { useWallClock } from '@/hooks/useWallClock'
import { gateAnswer, NOTICE_MS, withAnswer, type GateAnswer } from './gate'
import { entryStore } from './persistence'

/** The browser's side of the gate: who has signed in on this device, and how long it stays open without. */

const signedInHere = (): boolean => {
  const { signedIn } = entryStore.get()
  // A profile deleted since no longer counts. The first profile is not in the list until something about it is saved.
  const state = profilesStore.get()
  return [activeProfile(state), ...state.profiles].some(({ id }) => signedIn.includes(id))
}

/**
 * Fixed when the app opens, so an ended session never closes a lesson half way: it is asked for at the next opening.
 * Signing out here ends it at once.
 */
let remembered = false

/** At startup: remembers sign-ins, and gives a device already trained on its notice. */
export function startEntry(): void {
  if (!SIGN_IN_REQUIRED) return
  remembered = signedInHere()
  const { id } = activeProfile(profilesStore.get())
  let before: AccountState['phase'] = 'loading'
  const follow = () => {
    const state = accountStore.get(id)
    if (state.phase === before) return
    const signedOutHere = before === 'signed-in' && state.phase === 'signed-out'
    before = state.phase
    entryStore.set((entry) => ({ ...entry, signedIn: withAnswer(entry.signedIn, id, state) }))
    if (signedOutHere) remembered = signedInHere()
  }
  // The startup sync may have had the server's answer already.
  follow()
  accountStore.subscribe(follow)
  if (entryStore.get().openUntil === null) void giveNotice()
}

async function giveNotice(): Promise<void> {
  // Unreadable progress is still someone's: they get the notice.
  const trained = await profileHasProgress().catch(() => true)
  entryStore.set((entry) => ({ ...entry, openUntil: trained ? Date.now() + NOTICE_MS : 0 }))
}

const useOpenUntil = (): number | null =>
  useSyncExternalStore(entryStore.subscribe, entryStore.get, entryStore.get).openUntil

/** Whether pages that need an account open for this player now. */
export function useGate(): GateAnswer {
  const account = useAccount(activeProfile(useProfiles()).id)
  const openUntil = useOpenUntil() ?? undefined
  const now = useWallClock()
  return SIGN_IN_REQUIRED ? gateAnswer({ account, remembered, openUntil, now }) : 'open'
}

/** When this player's notice runs out, while it is running and they have yet to sign in. */
export function useNotice(now: number): number | null {
  const account = useAccount(activeProfile(useProfiles()).id)
  const openUntil = useOpenUntil()
  if (!SIGN_IN_REQUIRED || remembered || account.phase !== 'signed-out' || openUntil === null) return null
  return now < openUntil ? openUntil : null
}
