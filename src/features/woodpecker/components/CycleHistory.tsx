import { useId } from 'react'
import { formatDuration } from '@/lib/format'
import { cycleStats, cycleTargetMs, type WoodpeckerSet } from '../model'
import styles from './CycleHistory.module.css'

/** Per-cycle accuracy and time, with each cycle's halving target. */
export function CycleHistory({ set }: { set: WoodpeckerSet }) {
  const headingId = useId()

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        Cycles
      </h2>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Solved</th>
            <th scope="col">Time</th>
            <th scope="col">Target</th>
          </tr>
        </thead>
        <tbody>
          {set.cycles.map((cycle, index) => {
            const stats = cycleStats(set, cycle)
            const target = cycleTargetMs(set, index)
            const done = cycle.completedAt !== null
            const beatTarget = done && target !== null && stats.totalMs <= target
            return (
              <tr key={cycle.startedAt}>
                <th scope="row">{index + 1}</th>
                <td>
                  {stats.accuracy === null ? '—' : `${stats.accuracy}%`}
                  {!done && stats.attempted > 0 && (
                    <span className={styles.partial}> ({stats.attempted})</span>
                  )}
                </td>
                <td className={beatTarget ? styles.good : undefined}>{formatDuration(stats.totalMs)}</td>
                <td>{target === null ? '—' : formatDuration(target)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}
