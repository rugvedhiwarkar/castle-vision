import { deviceKind } from '@/features/cloud/api'
import type { Provider } from '@/features/community/account'
import { currentBrowser } from '@/lib/storage/keepData'
import type { UsageDetails, UsageEvent } from './events'
import { batchOf, withBatch, withCount, withSource, withStep, withVisit, type NewcomerStep } from './model'
import { usageStore } from './persistence'

/** The browser's side of usage counts: counting as players train, and sending the counts to the server. */

const SEND_DELAY_MS = 10_000

/** Counts `times` occurrences of `event`, unless the player turned counting off. Never throws. */
export function countUsage<E extends UsageEvent>(event: E, detail: UsageDetails[E], times = 1): void {
  try {
    if (!usageStore.get().share) return
    usageStore.set((state) => withCount(state, Date.now(), event, detail, times))
  } catch {
    // Counting is never worth breaking what the player is doing.
  }
}

/** A new device's step that is no event of its own: getting past the welcome. */
export function countStep(step: NewcomerStep): void {
  try {
    usageStore.set((state) => withStep(state, Date.now(), step))
  } catch {
    // As above.
  }
}

/** A sign-in button pressed; the page leaves for the provider right after. */
export function countSignInPress(provider: Provider): void {
  countUsage('sign-in-pressed', provider)
  countStep('pressed-sign-in')
}

/** The link this device came by, for the server to count an account made from it; null when counting is off. */
export function countedSource(): string | null {
  const { share, source } = usageStore.get()
  return share ? source : null
}

/**
 * Sends what has been counted. The counts leave the device before the request does and come back only if it fails:
 * a page being closed never hears the answer, and would otherwise send the same counts again next time. That also
 * keeps two tabs from sending them twice.
 */
export async function sendUsage(fetchImpl: typeof fetch = fetch): Promise<void> {
  const state = usageStore.refresh()
  // Offline, the days wait for the next try, a week at most.
  if (!state.share || !navigator.onLine) return
  const batch = batchOf(state, Date.now())
  if (Object.keys(state.days).length > 0) usageStore.set({ ...state, days: {} })
  if (!batch) return
  try {
    const response = await fetchImpl('/api/usage', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(batch),
      keepalive: true,
    })
    const answer: unknown = await response.json().catch(() => null)
    if (response.ok && (answer as { ok?: unknown } | null)?.ok === true) return
  } catch {
    // The connection failed, or there is no server here.
  }
  usageStore.refresh()
  usageStore.set((current) => withBatch(current, batch))
}

/**
 * At startup: counts the visit, the opening and the link that led here. `known`: a device trained on before, so not a
 * newcomer.
 */
export function startUsage({ known, source }: { known: boolean; source: string | null }): void {
  try {
    if (usageStore.get().share) {
      const now = Date.now()
      usageStore.set((state) => withSource(withVisit(state, now, known), now, source, known))
    }
  } catch {
    return
  }
  countUsage('app-opened', `${currentBrowser().standalone ? 'app' : 'tab'}-${deviceKind()}`)
  setTimeout(() => void sendUsage(), SEND_DELAY_MS)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void sendUsage()
  })
}
