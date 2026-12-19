import { TablebaseError } from '@/lib/lichess/tablebase'
import { NoPositionError } from './positions'

/** What to tell the player when a position could not be set up or judged. */
export function problemText(error: unknown): string {
  if (error instanceof TablebaseError) {
    return error.problem === 'rate-limited'
      ? 'Lichess asked for a short break. Try again in a minute.'
      : 'The tablebase could not be reached. Check the connection and try again.'
  }
  if (error instanceof NoPositionError) return 'No position could be set up for this ending.'
  return 'Something went wrong while looking at the position.'
}
