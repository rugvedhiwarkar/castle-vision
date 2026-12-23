import type { ReactNode } from 'react'
import type { EndingResults } from '@/features/endgames/persistence'
import styles from './PracticeDetails.module.css'

interface PracticeDetailsProps {
  /** The part of the list it belongs to. */
  part: string
  title: string
  /** The rule or the ending, in a sentence. */
  summary?: string | undefined
  /** Smaller print: how it is played. */
  note?: ReactNode
  /** The player's play-outs of it so far. */
  results?: EndingResults | undefined
}

/** Right of a practice page's board: what the chosen rule or ending is, and how the player has done. */
export function PracticeDetails({ part, title, summary, note, results }: PracticeDetailsProps) {
  return (
    <section className={styles.body} aria-label={title}>
      <p className={styles.meta}>{part}</p>
      <h2 className={styles.title}>{title}</h2>
      {summary && <p className={styles.summary}>{summary}</p>}
      {note && <p className={styles.meta}>{note}</p>}
      {results && (
        <p className={styles.meta}>
          {results.played} {results.played === 1 ? 'game' : 'games'} played · {results.solved} solved ·{' '}
          {results.clean} clean
        </p>
      )}
    </section>
  )
}
