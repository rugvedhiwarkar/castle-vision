/** Where players write to the developer: forwarded by Cloudflare Email Routing, so no personal address is shown. */
export const CONTACT_EMAIL = 'hello@castlevision.app'

interface SocialPage {
  name: string
  /** Null until the page exists: it is then shown as coming soon. */
  href: string | null
}

/** Castle Vision's own pages elsewhere. Give Discord its invite link here once the community opens. */
export const SOCIAL_PAGES: readonly SocialPage[] = [
  { name: 'Instagram', href: 'https://www.instagram.com/castlevisionchess/' },
  { name: 'YouTube', href: 'https://www.youtube.com/@castlevisionchess' },
  { name: 'Discord', href: null },
]
