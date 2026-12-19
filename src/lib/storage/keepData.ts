/**
 * Keeping a profile's progress through the browser's own clean-ups. Browsers may clear a site's
 * storage when the disk runs low unless the site's storage is persistent, and WebKit (Safari, and
 * every browser on iPhone and iPad) deletes it after seven days without a visit unless the app is
 * installed, whatever persistence says.
 */

/** What decides the seven-day rule, read from the browser by {@link currentBrowser}. */
export interface BrowserTraits {
  userAgent: string
  maxTouchPoints: number
  /** Running as an installed app (home screen or dock) rather than in a browser tab. */
  standalone: boolean
}

/** Where the seven-day rule applies, which also says how to install there; null where it does not. */
export type StorageRisk = 'ios' | 'mac-safari' | null

export function storageRisk({ userAgent, maxTouchPoints, standalone }: BrowserTraits): StorageRisk {
  if (standalone) return null
  // iPadOS asks for desktop pages and calls itself a Mac; only its touch screen gives it away.
  const mac = userAgent.includes('Macintosh')
  if (/iPhone|iPad|iPod/.test(userAgent) || (mac && maxTouchPoints > 1)) return 'ios'
  const safari = userAgent.includes('Safari/') && !/Chrome|Chromium|Edg|OPR|Firefox/.test(userAgent)
  return mac && safari ? 'mac-safari' : null
}

export function currentBrowser(): BrowserTraits {
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  return { userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints, standalone }
}

/**
 * Asks the browser to keep this site's storage. Chrome decides silently; Firefox asks the player,
 * so this is called only once there is progress worth keeping. Never throws.
 */
export async function requestPersistence(
  storage: Partial<Pick<StorageManager, 'persist' | 'persisted'>> | undefined,
): Promise<boolean> {
  if (!storage?.persist) return false
  try {
    if (await storage.persisted?.()) return true
    return await storage.persist()
  } catch {
    return false
  }
}

let requested: Promise<boolean> | null = null

/** {@link requestPersistence} for this browser, at most once per page. */
export function keepData(): Promise<boolean> {
  requested ??= requestPersistence(typeof navigator === 'undefined' ? undefined : navigator.storage)
  return requested
}
