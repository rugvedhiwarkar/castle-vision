import { useEffect, useSyncExternalStore } from 'react'
import { fetchAccount, type AccountState } from './account'

const LOADING: AccountState = { phase: 'loading' }

export interface AccountStore {
  /** The profile's account state; loading until {@link AccountStore.load} has an answer. */
  get: (profileId: string) => AccountState
  set: (profileId: string, state: AccountState) => void
  subscribe: (listener: () => void) => () => void
  /** Asks the server once per profile; later calls wait for nothing and change nothing. */
  load: (profileId: string) => Promise<void>
}

/**
 * Each profile's account state, shared by the top bar's menu and the Account card, so signing out in one shows in the
 * other at once. It is read once per profile and page load: every sign-in comes back through a full page load anyway.
 */
export function createAccountStore(fetchImpl?: typeof fetch): AccountStore {
  const states = new Map<string, AccountState>()
  const asking = new Set<string>()
  const listeners = new Set<() => void>()

  const set = (profileId: string, state: AccountState) => {
    states.set(profileId, state)
    for (const listener of listeners) listener()
  }

  return {
    get: (profileId) => states.get(profileId) ?? LOADING,
    set,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async load(profileId) {
      if (states.has(profileId) || asking.has(profileId)) return
      asking.add(profileId)
      try {
        const state = await fetchAccount(profileId, { fetch: fetchImpl })
        // A sign-out while the answer was on its way is newer than the answer.
        if (!states.has(profileId)) set(profileId, state)
      } finally {
        asking.delete(profileId)
      }
    },
  }
}

export const accountStore = createAccountStore()

/** The profile's account state, loaded on first use. */
export function useAccount(profileId: string): AccountState {
  const state = useSyncExternalStore(accountStore.subscribe, () => accountStore.get(profileId))
  useEffect(() => {
    void accountStore.load(profileId)
  }, [profileId])
  return state
}
