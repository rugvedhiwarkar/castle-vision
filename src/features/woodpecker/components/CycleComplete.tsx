import { useId } from 'react'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { formatDuration } from '@/lib/format'
import { cycleStats, cycleTargetMs, isSetComplete, type WoodpeckerSet } from '../model'
import styles from './CycleComplete.module.css'
import { WOODPECKER_PATH } from '../paths'

interface CycleCompleteProps {
  set: WoodpeckerSet
  onStartNext: () => void
}

/** Shown between cycles: the finished cycle's results and the next cycle's time goal. */
export function CycleComplete({ set, onStartNext }: CycleCompleteProps) {
  const headingId = useId()
  const index = set.cycles.length - 1
  const cycle = set.cycles[index]
  if (!cycle) return null

  const stats = cycleStats(set, cycle)
  const target = cycleTargetMs(set, index)
  const finished = isSetComplete(set)
  const nextGoal = stats.totalMs / 2

  return (
    <section className={styles.panel} aria-labelledby={headingId}>
      <p className={styles.eyebrow}>{finished ? 'Set complete' : `Cycle ${index + 1} complete`}</p>
      <h2 id={headingId} className={styles.title}>
        {finished ? `All ${set.targetCycles} cycles done` : 'Nice work. Rest, then go again.'}
      </h2>

      <dl className={styles.metrics}>
        <div>
          <dt>Solved</dt>
          <dd>
            {stats.solved} / {set.puzzleIds.length}
          </dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd>{stats.accuracy ?? 0}%</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>{formatDuration(stats.totalMs)}</dd>
        </div>
        {target !== null && (
          <div>
            <dt>Target</dt>
            <dd className={stats.totalMs <= target ? styles.good : styles.missed}>
              {formatDuration(target)}
            </dd>
          </div>
        )}
      </dl>

      {finished ? (
        <ButtonLink to={WOODPECKER_PATH} variant="primary">
          Back to sets
        </ButtonLink>
      ) : (
        <>
          <p className={styles.advice}>
            Take a day or two off, then solve the same {set.puzzleIds.length} puzzles again. Goal for cycle{' '}
            {index + 2}: under <strong>{formatDuration(nextGoal)}</strong>.
          </p>
          <Button variant="primary" onClick={onStartNext}>
            Start cycle {index + 2}
          </Button>
        </>
      )}
    </section>
  )
}
