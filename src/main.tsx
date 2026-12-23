import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { bindInstallPrompt, registerServiceWorker } from '@/app/pwa'
import { router } from '@/app/router'
import { bindAppearance } from '@/preferences/appearance'
import { preferencesStore } from '@/preferences/persistence'
import { bindSound } from '@/sound/bindSound'
import { putBlobIfAbsent } from '@/lib/storage/blobStore'
import { moveLegacyData } from '@/lib/storage/legacyData'
import { removeRetiredKeys } from '@/lib/storage/retiredKeys'
import { bindProfileSwitches } from '@/features/profiles/actions'
import { startEntry } from '@/features/entry/entry'
import { startCloudSync, syncAtStartup } from '@/features/cloud/cloudSync'
import { onboardingStore } from '@/features/onboarding/persistence'
import { sourceOf } from '@/features/usage/source'
import { startUsage } from '@/features/usage/usage'
import '@fontsource-variable/figtree'
import '@fontsource-variable/roboto-mono'
import '@/styles/tokens.css'
import '@/styles/global.css'

/** Long enough for the first page's pictures and Viktor's voice on a slow connection. */
const FIRST_PAGE_SETTLE_MS = 2000

// Read at once: a new visitor is sent on to the welcome, whose address no longer says which link they came by.
const source = sourceOf(window.location.search)

// Data saved under the project's former name moves first, before anything reads it.
await moveLegacyData(putBlobIfAbsent)
try {
  removeRetiredKeys(localStorage)
} catch (error) {
  // Leftover settings are harmless; the app starts regardless.
  console.error('Could not remove retired settings', error)
}

// A signed-in profile takes what its other devices saved before any store reads it; if it took anything, the page
// reloads and this load stops here.
if ((await syncAtStartup()) === 'continue') start()

function start(): void {
  // A profile switched in another tab reloads this one under the new profile.
  bindProfileSwitches()

  // Installable app: the browser's install prompt, and offline caching in production builds. Caching downloads the
  // whole app, so it waits for the first page rather than slowing it down.
  bindInstallPrompt()
  afterFirstPage(registerServiceWorker)

  // Before the first render, so the chosen theme and board skin never flash.
  bindAppearance(preferencesStore)
  bindSound(preferencesStore)

  // Before the first render, so no page shows behind the way to sign in.
  startEntry()

  const container = document.getElementById('root')
  if (!container) throw new Error('Root element #root not found')

  createRoot(container).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )

  // Saves to the player's account from here on, once their sign-in is known.
  startCloudSync()
  // Anonymous totals, unless the player turned them off in Preferences.
  startUsage({ known: onboardingStore.get().status !== 'pending', source })
}

/** Runs once the page the player opened has its code, or failed to load, and has had a moment to fetch its pictures. */
function afterFirstPage(run: () => void): void {
  const settle = () => setTimeout(run, FIRST_PAGE_SETTLE_MS)
  if (router.state.initialized) {
    settle()
    return
  }
  const stop = router.subscribe(({ initialized }) => {
    if (!initialized) return
    stop()
    settle()
  })
}
