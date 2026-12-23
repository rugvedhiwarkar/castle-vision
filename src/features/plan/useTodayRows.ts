import { historyStore, squareBookStore } from '@/features/coordinates/persistence'
import { coordinateWarmup, type Warmup } from '@/features/coordinates/progress'
import { usePersistentState } from '@/hooks/usePersistentState'
import type { PlanSession } from './plan'
import { sessionStatus, type SessionStatus, type TodayActivity } from './today'

export const WARMUP_ID = 'coordinates'

export interface TodayRow {
  id: string
  title: string
  status: SessionStatus
  minutes: number
}

/** Today's sessions in order, the warm-up first, as the Training Plan and Home both list them. */
export function useTodayRows(
  plan: readonly PlanSession[],
  today: TodayActivity,
  now: number,
): { rows: TodayRow[]; warmup: Warmup } {
  const [rounds] = usePersistentState(historyStore)
  const [squareBook] = usePersistentState(squareBookStore)
  const warmup = coordinateWarmup(rounds, squareBook, now)
  return {
    warmup,
    rows: [
      {
        id: WARMUP_ID,
        title: 'Coordinates warm-up',
        status: warmup.doneToday ? 'done' : 'new',
        minutes: 1,
      },
      ...plan.map((session) => ({
        id: session.kind,
        title: session.title,
        status: sessionStatus(session, today),
        minutes: session.minutes,
      })),
    ],
  }
}
