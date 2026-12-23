/**
 * Recovering when a page's code cannot be loaded: a new version went online while this one was open and its files are
 * gone, or a wrong answer was cached in their place.
 */

/** How the browsers word a failed `import()`: Chromium, Firefox, Safari; then Vite, for a page's styles. */
const FAILED_IMPORT =
  /dynamically imported module|importing a module script failed|is not a valid javascript mime type|unable to preload css/i

export const isFailedImport = (error: unknown): boolean =>
  error instanceof Error && FAILED_IMPORT.test(error.message)

/** A second failure this soon after a reload is not a new version: reloading again would go round in circles. */
export const RETRY_AFTER_MS = 60 * 1000

const LAST_RELOAD = 'castle-vision:reloaded-for-update'

/** Whether to reload for a failed import, given when that was last done (as stored, if ever). */
export const mayReload = (last: string | null, now: number): boolean =>
  last === null || !(now - Number(last) < RETRY_AFTER_MS)

/**
 * The service worker's own rules (src/sw/strategy.ts), repeated here: it is built as one file and may not share code
 * with the app. A test keeps the two alike.
 */
export const isShellCache = (name: string): boolean => name.startsWith('castle-vision-shell-')
export const isPageInstead = (response: Pick<Response, 'headers'>): boolean =>
  (response.headers.get('content-type') ?? '').includes('text/html')

/** Files a cache holds the app's page for, replaced by what the host has now. */
async function repairCaches(): Promise<void> {
  if (!('caches' in window)) return
  const names = (await caches.keys()).filter(isShellCache)
  await Promise.all(
    names.map(async (name) => {
      const cache = await caches.open(name)
      const requests = await cache.keys()
      await Promise.all(
        requests.map(async (request) => {
          // The app's page itself belongs there, under the base address.
          if (new URL(request.url).pathname === import.meta.env.BASE_URL) return
          const saved = await cache.match(request, { ignoreVary: true })
          if (!saved || !isPageInstead(saved)) return
          await cache.delete(request, { ignoreVary: true })
          await fetch(request.url, { cache: 'reload' })
        }),
      )
    }),
  )
}

/** Mends the caches and reloads on the newest version. */
export async function reloadFresh(): Promise<void> {
  try {
    await repairCaches()
  } catch (error) {
    // Offline, or storage is blocked: the reload is still the best chance.
    console.error('Could not repair the saved files', error)
  }
  window.location.reload()
}

/** Whether the app may reload by itself now; if it just did, the player should decide. */
export function canRecover(now: number): boolean {
  try {
    return mayReload(sessionStorage.getItem(LAST_RELOAD), now)
  } catch {
    // Without a memory of the last reload, repeating it could never stop.
    return false
  }
}

export function recoverFromFailedImport(now: number): void {
  sessionStorage.setItem(LAST_RELOAD, String(now))
  void reloadFresh()
}
