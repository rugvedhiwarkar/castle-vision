import { useId } from 'react'
import { DRILL_LABELS, type RoundResult } from '../model'
import { stepById } from '../path'
import styles from './RecentRounds.module.css'

interface RecentRoundsProps {
  history: readonly RoundResult[]
  limit?: number
}

const describeRound = (round: RoundResult): string =>
  round.step !== null
    ? `Path · ${stepById(round.step).title}`
    : [
        DRILL_LABELS[round.mode],
        round.orientation,
        round.survival ? 'survival' : round.length ? `${round.length}s` : 'untimed',
        ...(round.focus === 'weak' ? ['weak squares'] : []),
        ...(round.showCoordinates ? ['labels on'] : []),
      ].join(' · ')

export function RecentRounds({ history, limit = 6 }: RecentRoundsProps) {
  const headingId = useId()
  if (history.length === 0) return null

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        Recent rounds
      </h2>
      <ol className={styles.list}>
        {history.slice(0, limit).map((round) => (
          <li key={round.id} className={styles.item}>
            <span>{describeRound(round)}</span>
            <span className={styles.score}>
              <span className={styles.correct}>{round.correct}</span>
              {' / '}
              <span className={styles.wrong}>{round.mistakes}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
