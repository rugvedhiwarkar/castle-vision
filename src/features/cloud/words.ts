import type { CloudProblem, CloudStatus } from './controller'

/** What the Account card says about the cloud save, from the sync's status. */

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** How long ago `at` was, as a player reads it: "just now", "5 minutes ago", "yesterday". */
export function timeAgo(at: number, now: number): string {
  const elapsed = Math.max(0, now - at)
  if (elapsed < MINUTE) return 'just now'
  if (elapsed < HOUR) {
    const minutes = Math.floor(elapsed / MINUTE)
    return minutes === 1 ? 'a minute ago' : `${minutes} minutes ago`
  }
  if (elapsed < DAY) {
    const hours = Math.floor(elapsed / HOUR)
    return hours === 1 ? 'an hour ago' : `${hours} hours ago`
  }
  const days = Math.floor(elapsed / DAY)
  return days === 1 ? 'yesterday' : `${days} days ago`
}

const PROBLEMS: Readonly<Record<CloudProblem, string>> = {
  offline:
    'Could not reach your account just now. Your progress is safe here, and saves when the connection is back.',
  busy: 'Your other devices were saving at the same moment. This one tries again shortly.',
  'too-large': 'Your progress has grown past what an account can keep. It stays safe on this device.',
  'newer-version': 'Your account was saved by a newer version of Castle Vision. Reload the page to update.',
}

export interface StatusWords {
  line: string
  problem: string | null
}

export function statusWords(status: CloudStatus, now: number): StatusWords | null {
  switch (status.phase) {
    case 'off':
    case 'choose':
    case 'taken':
      return null
    case 'working':
      return { line: 'Saving to your account…', problem: null }
    case 'load-waiting':
      return { line: 'Progress from your other device is ready to load.', problem: null }
    case 'ready':
      return {
        line:
          status.syncedAt === null
            ? 'Your progress saves to your account.'
            : `Saved to your account ${timeAgo(status.syncedAt, now)}.`,
        problem: status.problem && PROBLEMS[status.problem],
      }
  }
}
