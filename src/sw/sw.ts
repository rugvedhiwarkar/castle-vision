import { DATA_CACHE, isPageInstead, shellCache, staleShellCaches, strategyFor } from './strategy'

/**
 * Castle Vision's service worker: makes the installed app open and work offline. The app's
 * code is cached when a build is installed; data is cached the first time it is used. A new
 * build waits until the page asks it to take over, so code never changes under a session.
 */

declare const self: ServiceWorkerGlobalScope

/** Replaced when the app is built (see vite.config.ts) with this build's version and files. */
// The name is a build-time placeholder, deliberately unlike any real identifier.
// oxlint-disable-next-line no-underscore-dangle
declare const __PRECACHE_MANIFEST__: { version: string; files: string[] }

// oxlint-disable-next-line no-underscore-dangle
const { version, files } = __PRECACHE_MANIFEST__
const SHELL = shellCache(version)
const BASE = new URL(self.registration.scope).pathname
/** The app's page is cached under the base path itself, as hosts serve it there. */
const APP_PAGE = BASE

/**
 * Every cached file is one of the app's own static files, the same for every request, so a
 * host's `Vary` header (Origin, Accept-Encoding) must not stop a cached copy from matching.
 */
const MATCH: CacheQueryOptions = { ignoreVary: true }

/** Only complete, same-origin files are worth keeping. */
const cacheable = (response: Response): boolean =>
  response.ok && response.type === 'basic' && !isPageInstead(response)

/** Never throws: a file that could not be kept, for want of space say, still reaches the page that asked for it. */
async function store(cacheName: string, request: Request, response: Response): Promise<void> {
  if (!cacheable(response)) return
  try {
    const cache = await caches.open(cacheName)
    await cache.put(request, response)
  } catch {
    // Fetched again the next time it is needed.
  }
}

async function cacheFirst(request: Request, cacheName: string): Promise<Response> {
  const cached = await caches.match(request, MATCH)
  if (cached && !isPageInstead(cached)) return cached
  let response = await fetch(request)
  // The browser's own cache may hold the wrong answer for hours: ask the host itself.
  if (isPageInstead(response)) response = await fetch(request, { cache: 'reload' })
  await store(cacheName, request, response.clone())
  return response
}

async function staleWhileRevalidate(event: FetchEvent): Promise<Response> {
  const cached = await caches.match(event.request, MATCH)
  // Checked with the host each time, or a changed file could stay out of date for as long as the browser keeps it.
  const refreshed = fetch(event.request, { cache: 'no-cache' }).then(async (response) => {
    await store(DATA_CACHE, event.request, response.clone())
    return response
  })
  if (cached && !isPageInstead(cached)) {
    // Refresh in the background, keeping the worker alive until it is done.
    event.waitUntil(refreshed.catch(() => undefined))
    return cached
  }
  return refreshed
}

/**
 * Caches a build's page and files. If the host does not have them all yet the install fails, and the browser tries
 * again at its next check, while the build before this one keeps working.
 */
async function cacheShell(): Promise<void> {
  const cache = await caches.open(SHELL)
  await cache.addAll([BASE, ...files.map((file) => `${BASE}${file}`)].map(fresh))
  const saved = await Promise.all(files.map((file) => cache.match(`${BASE}${file}`, MATCH)))
  if (saved.every((response) => response && !isPageInstead(response))) return
  await caches.delete(SHELL)
  throw new Error('The host does not have every file of this build yet')
}

/** Asked of the host, not of the browser's cache. */
const fresh = (url: string): Request => new Request(url, { cache: 'no-cache' })

/** Every page is the same single-page app, so the cached app page stands in for any of them. */
const cachedAppPage = async (): Promise<Response | undefined> =>
  caches.match(APP_PAGE, { ...MATCH, cacheName: SHELL })

async function navigation(request: Request): Promise<Response> {
  try {
    const response = await fetch(request)
    // A host whose server is down answers 5xx; the saved app is better than its error page.
    if (response.status >= 500) return (await cachedAppPage()) ?? response
    return response
  } catch {
    return (await cachedAppPage()) ?? Response.error()
  }
}

/** The Static Routing API, where the browser has it (Chromium); TypeScript's library does not know it yet. */
interface RoutingInstallEvent extends ExtendableEvent {
  addRoutes?: (rules: { condition: { urlPattern: string }; source: 'network' }) => Promise<void>
}

self.addEventListener('install', (event) => {
  // The server's routes go straight to the network. A request that passes through here can be dropped when its page
  // is closing, which is when the usage counts are sent. Without routing, the fetch handler lets them through as before.
  const routed = (event as RoutingInstallEvent).addRoutes?.({
    condition: { urlPattern: `${BASE}api/*` },
    source: 'network',
  })
  if (routed) event.waitUntil(routed.catch(() => undefined))
  event.waitUntil(cacheShell())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await Promise.all(staleShellCaches(await caches.keys(), SHELL).map((name) => caches.delete(name)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if ((event.data as { type?: unknown } | null)?.type === 'SKIP_WAITING') void self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  switch (strategyFor(request, self.location.origin, BASE)) {
    case 'network':
      return
    case 'navigation':
      event.respondWith(navigation(request))
      return
    case 'cache-first':
      event.respondWith(
        cacheFirst(request, new URL(request.url).pathname.startsWith(`${BASE}assets/`) ? SHELL : DATA_CACHE),
      )
      return
    case 'stale-while-revalidate':
      event.respondWith(staleWhileRevalidate(event))
  }
})
