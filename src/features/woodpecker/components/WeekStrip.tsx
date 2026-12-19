import { cx } from '@/lib/cx'
import type { WoodpeckerSet } from '../model'
import { currentWeek, WEEKDAYS, type DayStatus, type Schedule } from '../schedule'
import styles from './WeekStrip.module.css'

const STATUS_TEXT: Record<DayStatus, string> = {
  done: 'goal met',
  partial: 'goal not met',
  missed: 'missed',
  today: 'today',
  upcoming: 'training day',
  rest: 'rest day',
  inactive: 'before this set',
}

interface WeekStripProps {
  set: WoodpeckerSet
  schedule: Schedule
  now: number
}

/** This week at a glance: which training days met the goal, which were missed. */
export function WeekStrip({ set, schedule, now }: WeekStripProps) {
  const week = currentWeek(set, schedule, now)
  return (
    <ol className={styles.week} aria-label="This week">
      {week.map(({ day, weekday, status, done }) => {
        const label = WEEKDAYS.find((entry) => entry.day === weekday)
        return (
          <li
            key={day}
            className={cx(styles.day, styles[status])}
            title={`${label?.long}: ${STATUS_TEXT[status]}${done > 0 ? ` (${done} solved)` : ''}`}
          >
            <span aria-hidden="true">{label?.short.charAt(0)}</span>
            <span className="visually-hidden">
              {label?.long}: {STATUS_TEXT[status]}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
