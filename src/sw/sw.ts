import { DATA_CACHE, shellCache, staleShellCaches, strategyFor } from './strategy'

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

/** Only complete, same-origin answers are worth keeping. */
const cacheable = (response: Response): boolean => response.ok && response.type === 'basic'

async function store(cacheName: string, request: Request, response: Response): Promise<void> {
  if (!cacheable(response)) return
  const cache = await caches.open(cacheName)
  await cache.put(request, response)
}

async function cacheFirst(request: Request, cacheName: string): Promise<Response> {
  const cached = await caches.match(request, MATCH)
  if (cached) return cached
  const response = await fetch(request)
  await store(cacheName, request, response.clone())
  return response
}

async function staleWhileRevalidate(event: FetchEvent): Promise<Response> {
  const cached = await caches.match(event.request, MATCH)
  const refreshed = fetch(event.request).then(async (response) => {
    await store(DATA_CACHE, event.request, response.clone())
    return response
  })
  if (cached) {
    // Refresh in the background, keeping the worker alive until it is done.
    event.waitUntil(refreshed.catch(() => undefined))
    return cached
  }
  return refreshed
}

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

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) => cache.addAll([BASE, ...files.map((file) => `${BASE}${file}`)])),
  )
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
