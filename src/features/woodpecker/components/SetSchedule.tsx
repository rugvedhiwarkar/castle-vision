import { useId } from 'react'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { cx } from '@/lib/cx'
import { formatDate } from '@/lib/format'
import {
  daysNeeded,
  describeDays,
  PER_DAY_OPTIONS,
  projectedFinish,
  WEEKDAYS,
  type Schedule,
  type Weekday,
} from '../schedule'
import styles from './SetForm.module.css'

const PLAN_OPTIONS = [
  { value: 'daily', label: 'Daily Goal' },
  { value: 'free', label: 'No Schedule' },
] as const

interface SetScheduleProps {
  /** The schedule being put together; it may have no days yet. */
  value: Schedule
  scheduled: boolean
  onSchedule: (scheduled: boolean) => void
  onChange: (value: Schedule) => void
  /** Puzzles in the set. */
  size: number
  now: number
}

/** When a new set is trained, and how long its first cycle takes that way. */
export function SetSchedule({ value, scheduled, onSchedule, onChange, size, now }: SetScheduleProps) {
  const daysId = useId()
  const { perDay, days } = value
  const toggleDay = (day: Weekday) =>
    onChange({
      ...value,
      days: days.includes(day) ? days.filter((other) => other !== day) : [...days, day],
    })
  const finish = days.length > 0 && size > 0 ? projectedFinish(size, value, now) : null

  return (
    <section className={styles.card} aria-label="Schedule">
      <SegmentedControl
        label="Training Plan"
        value={scheduled ? 'daily' : 'free'}
        options={PLAN_OPTIONS}
        onChange={(plan) => onSchedule(plan === 'daily')}
      />
      {scheduled && (
        <>
          <SegmentedControl
            label="Puzzles a Day"
            columns={4}
            value={perDay}
            options={PER_DAY_OPTIONS.map((option) => ({ value: option, label: String(option) }))}
            onChange={(next) => onChange({ ...value, perDay: next })}
          />
          <div className={styles.field}>
            <span className={styles.label} id={daysId}>
              Training Days
            </span>
            <div className={styles.days} role="group" aria-labelledby={daysId}>
              {WEEKDAYS.map(({ day, short, long }) => (
                <button
                  key={day}
                  type="button"
                  aria-pressed={days.includes(day)}
                  aria-label={long}
                  className={cx(styles.day, days.includes(day) && styles.dayOn)}
                  onClick={() => toggleDay(day)}
                >
                  {short}
                </button>
              ))}
            </div>
          </div>
          {days.length === 0 && <p className={styles.hint}>Pick at least one training day.</p>}
          {days.length > 0 && size > 0 && (
            <p className={styles.hint}>
              {perDay} puzzles, {describeDays(days)}: cycle 1 takes{' '}
              <strong>{daysNeeded(size, value)} training days</strong>
              {finish !== null && <>, finishing around {formatDate(finish)}</>}.
            </p>
          )}
        </>
      )}
    </section>
  )
}
