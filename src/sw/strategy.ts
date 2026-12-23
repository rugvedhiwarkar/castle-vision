/**
 * Which cache answers which request, decided without any browser API so it can be tested.
 * The service worker (sw.ts) only carries these decisions out.
 */

export type Strategy =
  /** The browser fetches it as if there were no service worker. */
  | 'network'
  /** Pages: the network when online, the cached app shell when not. */
  | 'navigation'
  /** Files whose URL changes with their content: once cached, always served from the cache. */
  | 'cache-first'
  /** Files that may change in place: served from the cache, refreshed in the background. */
  | 'stale-while-revalidate'

const PREFIX = 'castle-vision'

/** The app's code and page for one build; replaced as a whole on update. */
export const shellCache = (version: string): string => `${PREFIX}-shell-${version}`

const isShellCache = (name: string): boolean => name.startsWith(`${PREFIX}-shell-`)

/** Data fetched as it is used (puzzles, the engine, tablebases, boards, voices); kept across updates. */
export const DATA_CACHE = `${PREFIX}-data-v1`

/** Folders of data served from `public/`, cached the first time they are used. */
const DATA_FOLDERS = new Set([
  'data',
  'engines',
  'pieces',
  'boards',
  'sounds',
  'audio',
  'backgrounds',
  'icons',
])

/** A URL whose content can never change: a version query, a `.vN.` name or a hex content hash (voice lines). */
const isVersioned = (url: URL): boolean =>
  url.searchParams.has('v') ||
  /[.-]v\d+\./.test(url.pathname) ||
  /(?:^|[/-])[0-9a-f]{12,}\.\w+$/.test(url.pathname)

export interface RequestInfo {
  url: string
  method: string
  mode: string
}

export function strategyFor(request: RequestInfo, origin: string, base = '/'): Strategy {
  if (request.method !== 'GET') return 'network'
  const url = new URL(request.url)
  // Lichess, Chess.com and Claude answer live; their own caching applies.
  if (url.origin !== origin) return 'network'
  const path = url.pathname.startsWith(base) ? url.pathname.slice(base.length) : url.pathname.slice(1)
  // The community server answers live, sign-in redirects included, which the app shell must not catch.
  if (path.startsWith('api/')) return 'network'
  if (request.mode === 'navigate') return 'navigation'
  if (path.startsWith('assets/')) return 'cache-first'
  // The Maia worker keeps its 44 MB model in a cache of its own; a second copy would waste space.
  if (path.startsWith('models/')) return 'network'
  // Tablebase files are fixed (checked against pinned checksums), so a cached copy never goes stale.
  if (path.startsWith('tablebase/')) return 'cache-first'
  const folder = path.split('/')[0] ?? ''
  if (DATA_FOLDERS.has(folder)) return isVersioned(url) ? 'cache-first' : 'stale-while-revalidate'
  if (path === 'favicon.svg' || path === 'manifest.webmanifest') return 'stale-while-revalidate'
  return 'network'
}

/**
 * Whether the host answered with the app's page instead of the file asked for. It does so, with status 200, for any
 * address it does not know: a file of a build that is still spreading across its servers, or of one that is gone.
 * None of the app's own files is a web page, so such an answer must never be kept as one.
 */
export const isPageInstead = (response: Pick<Response, 'headers'>): boolean =>
  (response.headers.get('content-type') ?? '').includes('text/html')

/** Caches from earlier builds, to delete once a new build takes over; data caches survive. */
export const staleShellCaches = (names: readonly string[], current: string): string[] =>
  names.filter((name) => isShellCache(name) && name !== current)
