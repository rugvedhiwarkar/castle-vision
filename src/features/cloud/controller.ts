import type { StorageChange } from '@/lib/storage/storageEvents'
import { SaveApiError } from './api'
import { SaveFormatError } from './format'
import type { Strategy } from './merge'
import type { SyncOutcome, SyncRequest } from './sync'

/**
 * When the cloud sync runs, and what the player is told (docs/plans/accounts-and-cloud-save.md, Part 2, "Syncing"):
 * two minutes after the last change, when the tab is hidden or comes back, and when the player asks. Changes the cloud
 * brings wait for the Load bar, since an open page cannot take them without reloading. Time, timers and the sync
 * itself are injected, so the scheduling is tested without a browser.
 */

export const QUIET_MS = 2 * 60 * 1000

export type CloudProblem = 'offline' | 'too-large' | 'newer-version' | 'busy'

export type CloudStatus =
  /** Not signed in, or this server keeps no saves. */
  | { phase: 'off' }
  | { phase: 'working'; syncedAt: number | null }
  | { phase: 'ready'; syncedAt: number | null; problem: CloudProblem | null }
  /** Progress from another device is waiting: the Load bar. */
  | { phase: 'load-waiting'; syncedAt: number | null }
  /** This profile's progress was last saved to another account: it may be someone else's. */
  | { phase: 'choose' }
  /** The account already syncs with another profile on this device. */
  | { phase: 'taken'; profileName: string }

export type AccountAnswer = { accountId: string; cloudSave: boolean } | null

export interface ControllerDeps {
  run: (request: SyncRequest) => Promise<SyncOutcome>
  /** The account this profile's sync state was last linked to. */
  linkedAccount: () => string | null
  lastSyncedAt: () => number | null
  hasLocalProgress: () => Promise<boolean>
  cloudHasSave: () => Promise<boolean>
  /** The name of another profile on this device synced with `accountId`, if any. */
  otherProfileWith: (accountId: string) => string | null
  recordChange: (change: StorageChange, at: number) => void
  /** Writes the changes recorded so far to storage, where the sync reads them. */
  flushChanges: () => void
  reload: () => void
  now: () => number
  setTimer: (run: () => void, ms: number) => unknown
  clearTimer: (timer: unknown) => void
}

export interface CloudController {
  status(): CloudStatus
  subscribe(listener: () => void): () => void
  /** The signed-in account as the server reports it, or null when signed out or unavailable. */
  setAccount(account: AccountAnswer): void
  noteChange(change: StorageChange): void
  /** Syncs now: the player's button, the tab hidden or shown, the network back. */
  syncNow(): Promise<void>
  /** The Load bar: takes the cloud's changes and reloads. */
  load(): Promise<void>
  /** The player's choice when this profile's progress was last saved to another account. */
  choose(strategy: Strategy): Promise<void>
  /**
   * Saves everything to the account before this profile is removed from the device (signing out on a shared
   * computer): taking the cloud's changes too, without reloading. Resolves to whether all of it is now in the account.
   */
  saveBeforeLeaving(): Promise<boolean>
}

/** Whether this profile's progress is being saved to the account, so removing it from the device loses nothing. */
export const savesToAccount = (status: CloudStatus): boolean =>
  status.phase === 'working' || status.phase === 'ready' || status.phase === 'load-waiting'

const problemOf = (error: unknown): CloudProblem => {
  if (error instanceof SaveFormatError) return 'newer-version'
  if (error instanceof SaveApiError && error.reason === 'too-large') return 'too-large'
  return 'offline'
}

export function createCloudController(deps: ControllerDeps): CloudController {
  const listeners = new Set<() => void>()
  let status: CloudStatus = { phase: 'off' }
  let account: AccountAnswer = null
  let timer: unknown
  /** One sync at a time in this tab; across tabs, `run` holds a lock. */
  let running: Promise<void> = Promise.resolve()

  const publish = (next: CloudStatus) => {
    status = next
    for (const listener of listeners) listener()
  }

  const ready = (problem: CloudProblem | null = null) =>
    publish({ phase: 'ready', syncedAt: deps.lastSyncedAt(), problem })

  const linked = () => account !== null && account.cloudSave && deps.linkedAccount() === account.accountId

  const serially = (task: () => Promise<void>): Promise<void> => {
    running = running.then(task, task)
    return running
  }

  /** Runs one sync and turns its outcome into what the player sees. */
  const runSync = async (request: Omit<SyncRequest, 'accountId'>) => {
    if (!account) return
    deps.flushChanges()
    publish({ phase: 'working', syncedAt: deps.lastSyncedAt() })
    try {
      const outcome = await deps.run({ ...request, accountId: account.accountId })
      if (outcome.kind === 'synced' && outcome.applied) return deps.reload()
      if (outcome.kind === 'needs-load')
        return publish({ phase: 'load-waiting', syncedAt: deps.lastSyncedAt() })
      if (outcome.kind === 'other-account') return publish({ phase: 'off' })
      ready(outcome.kind === 'busy' ? 'busy' : null)
    } catch (error) {
      if (error instanceof SaveApiError && error.reason === 'signed-out') return publish({ phase: 'off' })
      ready(problemOf(error))
    }
  }

  /** An account this profile has not synced with: upload, download, combine or ask, by what each side holds. */
  const link = async () => {
    if (!account) return
    const taken = deps.otherProfileWith(account.accountId)
    if (taken !== null) return publish({ phase: 'taken', profileName: taken })
    publish({ phase: 'working', syncedAt: null })
    try {
      const [cloudHasSave, localHasProgress] = await Promise.all([
        deps.cloudHasSave(),
        deps.hasLocalProgress(),
      ])
      // Asked for an account without a save too: on a shared computer, a new player's would take the last one's.
      if (localHasProgress && deps.linkedAccount() !== null) return publish({ phase: 'choose' })
      if (!cloudHasSave) return await runSync({ strategy: 'local', canApply: () => true })
      if (!localHasProgress) return await runSync({ strategy: 'remote', canApply: () => true })
      await runSync({ strategy: 'join', canApply: () => true })
    } catch (error) {
      ready(problemOf(error))
    }
  }

  const schedule = () => {
    if (timer !== undefined) deps.clearTimer(timer)
    timer = deps.setTimer(() => {
      timer = undefined
      void controller.syncNow()
    }, QUIET_MS)
  }

  const controller: CloudController = {
    status: () => status,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    setAccount(next) {
      account = next
      if (!next?.cloudSave) return publish({ phase: 'off' })
      void serially(() => (linked() ? runSync({ canApply: () => false }) : link()))
    },
    noteChange(change) {
      deps.recordChange(change, deps.now())
      if (linked()) schedule()
    },
    syncNow() {
      if (!linked() || status.phase === 'load-waiting') return Promise.resolve()
      return serially(() => runSync({ canApply: () => false }))
    },
    load() {
      if (!linked()) return Promise.resolve()
      return serially(() => runSync({ canApply: () => true }))
    },
    choose(strategy) {
      if (!account?.cloudSave || status.phase !== 'choose') return Promise.resolve()
      return serially(() => runSync({ strategy, canApply: () => true }))
    },
    async saveBeforeLeaving() {
      let saved = false
      await serially(async () => {
        if (!account || !linked()) return
        deps.flushChanges()
        publish({ phase: 'working', syncedAt: deps.lastSyncedAt() })
        try {
          const outcome = await deps.run({ accountId: account.accountId, canApply: () => true })
          saved = outcome.kind === 'synced'
          ready(outcome.kind === 'busy' ? 'busy' : null)
        } catch (error) {
          ready(problemOf(error))
        }
      })
      return saved
    },
  }
  return controller
}
