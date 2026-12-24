import type { Provider } from '@/features/community/account'
import type { GatedFeature } from '@/features/entry/features'
import type { LevelBandId } from '@/features/profiles/level'
import type { NewcomerStep } from './model'

/**
 * The events the app counts (docs/plans/accounts-and-cloud-save.md, Part 3), with the detail each carries. The server
 * keeps the same list (`USAGE_EVENTS` in server/usage.ts) and refuses anything else; a test keeps the two equal.
 * How a sign-in went is counted by the server itself, which sees it happen.
 */

export type DeviceKind = 'phone' | 'tablet' | 'computer'

export interface UsageDetails {
  /** Installed app or browser tab, and the kind of device. */
  'app-opened': `${'app' | 'tab'}-${DeviceKind}`
  'welcome-finished': LevelBandId | 'none'
  /** The course's id. */
  'chapter-started': string
  'chapter-finished': string
  'test-finished': string
  'puzzle-solved': ''
  'daily-finished': 'solved' | 'shown'
  'daily-shared': ''
  'woodpecker-set-finished': ''
  'game-finished': 'maia' | 'coach'
  'games-imported': 'lichess' | 'chesscom' | 'pgn'
  'review-opened': ''
  'coach-asked': ''
  'playout-finished': ''
  'sign-in-pressed': Provider
  /** A page that needs an account, shown to someone without one. */
  'sign-in-asked': GatedFeature
  /** The link that brought a new player here, counted once for a device ({@link sourceOf} in source.ts). */
  'came-from': string
  /** A new device's step, after the Monday of the week it was first used. */
  newcomer: `${string}:${NewcomerStep}`
  /** The Monday of the week this device was first used. */
  returning: string
}

export type UsageEvent = keyof UsageDetails

/** The events at run time, for the test that compares them with the server's. */
export const APP_USAGE_EVENTS = [
  'app-opened',
  'welcome-finished',
  'chapter-started',
  'chapter-finished',
  'test-finished',
  'puzzle-solved',
  'daily-finished',
  'daily-shared',
  'woodpecker-set-finished',
  'game-finished',
  'games-imported',
  'review-opened',
  'coach-asked',
  'playout-finished',
  'sign-in-pressed',
  'sign-in-asked',
  'came-from',
  'newcomer',
  'returning',
] as const satisfies readonly UsageEvent[]
