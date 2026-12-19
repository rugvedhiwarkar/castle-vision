import { useSyncExternalStore } from 'react'

/**
 * The installable-app side of Castle Vision: registers the service worker in production
 * builds, offers a waiting update to the player instead of swapping code under them, and
 * keeps the browser's install prompt for an "Install" button.
 */

export interface PwaState {
  /** A new build is downloaded and waits for the player to reload. */
  updateReady: boolean
  /** The browser allows installing the app now. */
  installable: boolean
}

/** Chromium's install prompt event, not yet in the DOM typings. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** How often an open app checks for a new build. */
const UPDATE_CHECK_MS = 60 * 60 * 1000

let state: PwaState = { updateReady: false, installable: false }
const listeners = new Set<() => void>()
let waitingWorker: ServiceWorker | null = null
let installPrompt: InstallPromptEvent | null = null
let reloadRequested = false

function set(patch: Partial<PwaState>) {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const usePwa = (): PwaState =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  )

function offer(worker: ServiceWorker) {
  // Only an update replaces a worker already in control; the first install needs no reload.
  if (!navigator.serviceWorker.controller) return
  waitingWorker = worker
  set({ updateReady: true })
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const base = import.meta.env.BASE_URL
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadRequested) window.location.reload()
  })
  navigator.serviceWorker
    .register(`${base}sw.js`, { scope: base })
    .then((registration) => {
      if (registration.waiting) offer(registration.waiting)
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') offer(worker)
        })
      })
      setInterval(() => void registration.update().catch(() => undefined), UPDATE_CHECK_MS)
    })
    .catch((error: unknown) => {
      // The app works without it, only not offline.
      console.error('Service worker registration failed', error)
    })
}

/** Lets the waiting build take over; the page reloads once it has. */
export function applyUpdate(): void {
  if (!waitingWorker) return
  reloadRequested = true
  // A service worker has no target origin; that rule is written for window.postMessage.
  // oxlint-disable-next-line unicorn/require-post-message-target-origin
  waitingWorker.postMessage({ type: 'SKIP_WAITING' })
}

export function bindInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep the prompt for the app's own Install button instead of the browser's banner.
    event.preventDefault()
    installPrompt = event as InstallPromptEvent
    set({ installable: true })
  })
  window.addEventListener('appinstalled', () => {
    installPrompt = null
    set({ installable: false })
  })
}

export async function install(): Promise<void> {
  const prompt = installPrompt
  if (!prompt) return
  await prompt.prompt()
  await prompt.userChoice
  installPrompt = null
  set({ installable: false })
}
