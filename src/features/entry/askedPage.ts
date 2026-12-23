/** The page a player was on when asked to sign in, kept while the provider's page is open. */

const KEY = 'castle-vision:asked-page'

export const SIGNED_IN_PATH = '/signed-in'

/** `path` if it is one of the app's own pages, and Home otherwise: nothing stored may send the player elsewhere. */
export function ownPage(path: string | null, origin: string): string {
  if (!path?.startsWith('/')) return '/'
  try {
    const url = new URL(path, origin)
    if (url.origin !== origin || url.pathname === SIGNED_IN_PATH || url.pathname.startsWith('/api/'))
      return '/'
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return '/'
  }
}

export function rememberAskedPage(path: string): void {
  try {
    sessionStorage.setItem(KEY, path)
  } catch {
    // Without it the player lands on Home.
  }
}

export function askedPage(): string {
  try {
    return ownPage(sessionStorage.getItem(KEY), window.location.origin)
  } catch {
    return '/'
  }
}
