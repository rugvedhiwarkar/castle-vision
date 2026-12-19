/**
 * Whether the player is using the app right now: its page is visible and its window has the
 * focus. Background work that keeps the processor busy (game analysis) runs only then, so a
 * minimised or unfocused app leaves the computer alone.
 */
export const isAppInUse = (): boolean =>
  typeof document === 'undefined' || (document.visibilityState === 'visible' && document.hasFocus())

/** Calls `listener` whenever the app may have started or stopped being used. */
export function subscribeAppActivity(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  document.addEventListener('visibilitychange', listener)
  window.addEventListener('focus', listener)
  window.addEventListener('blur', listener)
  return () => {
    document.removeEventListener('visibilitychange', listener)
    window.removeEventListener('focus', listener)
    window.removeEventListener('blur', listener)
  }
}
