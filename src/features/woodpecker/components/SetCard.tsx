import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { useWallClock } from '@/hooks/useWallClock'
import { themeName } from '@/features/tactics/themeFilter'
import { formatDate, formatDuration } from '@/lib/format'
import {
  currentCycle,
  currentCycleIndex,
  cycleStats,
  isCycleComplete,
  isSetComplete,
  type WoodpeckerSet,
} from '../model'
import { describeDays, streak, todayProgress } from '../schedule'
import { WeekStrip } from './WeekStrip'
import styles from './SetCard.module.css'
import { setPath } from '../paths'

interface SetCardProps {
  set: WoodpeckerSet
  onDelete: (id: string) => void
}

function actionLabel(set: WoodpeckerSet): string {
  if (isSetComplete(set)) return 'Review'
  const cycle = currentCycle(set)
  if (cycle && isCycleComplete(set, cycle)) return `Start cycle ${set.cycles.length + 1}`
  return cycle?.attempts.length ? 'Continue' : 'Start'
}

export function SetCard({ set, onDelete }: SetCardProps) {
  const [confirming, setConfirming] = useState(false)
  const cycle = currentCycle(set)
  const stats = cycle ? cycleStats(set, cycle) : null
  const lastCompleted = set.cycles.findLast((c) => c.completedAt !== null)
  const lastStats = lastCompleted ? cycleStats(set, lastCompleted) : null
  const href = setPath(set.id)
  const now = useWallClock()
  const today = set.schedule ? todayProgress(set, set.schedule, now) : null
  const currentStreak = set.schedule ? streak(set, set.schedule, now) : 0

  return (
    <li className={styles.card}>
      <div className={styles.header}>
        <h3 className={styles.title}>{set.name}</h3>
        <span className={styles.badge}>
          {isSetComplete(set) ? 'Complete' : `Cycle ${currentCycleIndex(set) + 1} of ${set.targetCycles}`}
        </span>
      </div>

      <p className={styles.meta}>
        {set.puzzleIds.length} puzzles · {set.source === 'mistakes' ? 'from your mistakes' : 'rated'}{' '}
        {set.ratingRange[0]}–{set.ratingRange[1]} · created {formatDate(set.createdAt)}
      </p>
      {set.themes.length > 0 && (
        <p className={styles.themes}>
          {set.themes.slice(0, 5).map(themeName).join(', ')}
          {set.themes.length > 5 && ` +${set.themes.length - 5}`}
        </p>
      )}

      {set.schedule && today && !isSetComplete(set) && (
        <div className={styles.schedule}>
          <div className={styles.scheduleText}>
            <span className={today.met ? styles.goalMet : undefined}>
              {today.trainingDay || today.done > 0
                ? `Today ${Math.min(today.done, today.goal)}/${today.goal}${today.met ? ' ✓' : ''}`
                : 'Rest day'}
            </span>
            <span className={styles.meta}>
              {set.schedule.perDay}/day · {describeDays(set.schedule.days)}
              {currentStreak > 0 && ` · ${currentStreak}-day streak`}
            </span>
          </div>
          <WeekStrip set={set} schedule={set.schedule} now={now} />
        </div>
      )}

      {stats && (
        <div className={styles.progress}>
          <ProgressBar value={stats.progress} label={`Cycle ${currentCycleIndex(set) + 1} progress`} />
          <span className={styles.progressText}>
            {stats.attempted} / {set.puzzleIds.length}
          </span>
        </div>
      )}

      {lastStats && (
        <p className={styles.meta}>
          Last full cycle: {formatDuration(lastStats.totalMs)} · {lastStats.accuracy ?? 0}% solved
        </p>
      )}

      <div className={styles.actions}>
        <ButtonLink to={href} variant="primary">
          {actionLabel(set)}
        </ButtonLink>
        {confirming ? (
          <>
            <Button onClick={() => onDelete(set.id)} className={styles.danger}>
              Delete permanently
            </Button>
            <Button onClick={() => setConfirming(false)}>Cancel</Button>
          </>
        ) : (
          <Button onClick={() => setConfirming(true)} aria-label={`Delete ${set.name}`}>
            Delete
          </Button>
        )}
      </div>
    </li>
  )
}
