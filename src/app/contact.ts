import type { SOCIAL_LOGOS } from './socialLogos'

/** Where players write to the developer: forwarded by Cloudflare Email Routing, so no personal address is shown. */
export const CONTACT_EMAIL = 'hello@castlevision.app'

interface SocialPage {
  name: string
  logo: keyof typeof SOCIAL_LOGOS
  href: string
}

/** Castle Vision's own pages elsewhere. The Discord invite never expires. */
export const SOCIAL_PAGES: readonly SocialPage[] = [
  { name: 'Instagram', logo: 'instagram', href: 'https://www.instagram.com/castlevisionchess/' },
  { name: 'YouTube', logo: 'youtube', href: 'https://www.youtube.com/@castlevisionchess' },
  { name: 'Reddit', logo: 'reddit', href: 'https://www.reddit.com/user/castle-vision-chess/' },
  { name: 'Discord', logo: 'discord', href: 'https://discord.gg/8zPn9kfjKh' },
]
