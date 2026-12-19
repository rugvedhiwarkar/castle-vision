import type { EnumerableStorage } from './legacyData'
import { APP_ID } from './names'

/**
 * Key/value entries the app no longer uses, by their key within a profile. They are removed
 * at startup from every profile on the device, so nothing stale lingers or goes into backups.
 */
export const RETIRED_KEYS: readonly string[] = [
  // The sidebar, replaced by the top bar on 2026-11-15.
  'ui.sidebar.collapsed',
  'ui.sidebar.foldedGroups',
  // Preferences sections now start collapsed on every visit (2026-11-18).
  'ui.preferences.collapsed',
]

/** `castle-vision:<key>` (the first profile) or `castle-vision@<profile>:<key>` (the others). */
const isRetired = (key: string): boolean => {
  if (!key.startsWith(APP_ID)) return false
  const separator = key.indexOf(':')
  const namespace = key.slice(0, separator)
  if (separator < 0 || (namespace !== APP_ID && !namespace.startsWith(`${APP_ID}@`))) return false
  return RETIRED_KEYS.includes(key.slice(separator + 1))
}

/** Removes every retired entry from `storage`; returns how many there were. */
export function removeRetiredKeys(storage: EnumerableStorage): number {
  const retired: string[] = []
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (key !== null && isRetired(key)) retired.push(key)
  }
  for (const key of retired) storage.removeItem(key)
  return retired.length
}
