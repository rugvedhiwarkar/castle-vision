import { startOfDay } from '@/lib/time'
import type { PlanSession } from './plan'

/** How far today's sessions are, from what the player has trained since midnight. */

export interface TodayActivity {
  /** Rated puzzles played. */
  puzzles: number
  stormRuns: number
  openingMoves: number
  blunderPuzzles: number
  openings: { due: number; newAvailable: number }
  woodpecker: { goal: number | null; doneToday: number } | null
}

export type SessionStatus = 'done' | 'started' | 'new'

export const countToday = (times: readonly number[], now: number): number => {
  const today = startOfDay(now)
  return times.filter((at) => startOfDay(at) === today).length
}

const towards = (count: number, goal: number): SessionStatus =>
  count >= goal ? 'done' : count > 0 ? 'started' : 'new'

/**
 * A session is done once its own goal is met: the set's daily goal, no opening moves left for
 * today, or a rated puzzle for each planned minute. A game to review, which leaves no trace of
 * having been read, stays open.
 */
export function sessionStatus(
  { kind, minutes }: Pick<PlanSession, 'kind' | 'minutes'>,
  today: TodayActivity,
): SessionStatus {
  switch (kind) {
    case 'puzzles':
      return towards(today.puzzles, minutes)
    case 'storm':
      return towards(today.stormRuns, 1)
    case 'woodpecker':
      return towards(today.woodpecker?.doneToday ?? 0, today.woodpecker?.goal || Infinity)
    case 'openings':
      if (today.openings.due + today.openings.newAvailable === 0) return 'done'
      return towards(today.openingMoves, Infinity)
    case 'blunders':
      return towards(today.blunderPuzzles, Infinity)
    case 'game':
      return 'new'
  }
}
