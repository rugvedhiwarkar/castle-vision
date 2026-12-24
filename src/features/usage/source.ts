/**
 * Where a new player came from (docs/plans/growth-10000.md): links we post carry `?via=<source>`, so the Stats page can
 * tell which of them bring players. The server keeps the same list (`linkSource` in server/usage.ts); a test keeps the
 * two equal. The name is not `from`, which the welcome's own links use.
 */

export const LINK_PARAM = 'via'

/** The places we post links, each with one name. */
export const LINK_SOURCES = [
  'youtube',
  'instagram',
  'reddit',
  'lichess',
  'hacker-news',
  'product-hunt',
  'discord',
  'github',
  // The link in a shared Daily Puzzle result.
  'daily',
] as const

/** A club's or a creator's own code, such as `club-pune`: given out by hand, so not on the list. */
const PARTNER = /^(?:club|creator)-[a-z0-9]{1,24}$/

/** The source a link's address names, or null for none, or one nobody gave out. */
export function sourceOf(search: string): string | null {
  const value = new URLSearchParams(search).get(LINK_PARAM)?.trim().toLowerCase() ?? ''
  return (LINK_SOURCES as readonly string[]).includes(value) || PARTNER.test(value) ? value : null
}
