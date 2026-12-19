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
import '@fontsource-variable/lexend-deca'
import '@fontsource-variable/roboto-mono'
import '@/styles/tokens.css'
import '@/styles/global.css'

// Data saved under the project's former name moves first, before anything reads it.
await moveLegacyData(putBlobIfAbsent)
try {
  removeRetiredKeys(localStorage)
} catch (error) {
  // Leftover settings are harmless; the app starts regardless.
  console.error('Could not remove retired settings', error)
}

// A profile switched in another tab reloads this one under the new profile.
bindProfileSwitches()

// Installable app: offline caching in production builds, and the browser's install prompt.
registerServiceWorker()
bindInstallPrompt()

// Before the first render, so the chosen theme and board skin never flash.
bindAppearance(preferencesStore)
bindSound(preferencesStore)

const container = document.getElementById('root')
if (!container) throw new Error('Root element #root not found')

createRoot(container).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
