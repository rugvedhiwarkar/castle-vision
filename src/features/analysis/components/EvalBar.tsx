import type { Color } from '@/lib/chess/square'
import type { Score } from '../engine'
import { formatScore, whiteBarPercent } from '../evaluation'
import styles from './EvalBar.module.css'

interface EvalBarProps {
  score: Score | null
  /** The side shown at the bottom of the board. */
  orientation: Color
}

/** A vertical bar beside the board: White's share grows from White's side. */
export function EvalBar({ score, orientation }: EvalBarProps) {
  const white = score ? whiteBarPercent(score) : 50
  const label = score ? formatScore(score) : null
  const whiteAhead = white >= 50
  return (
    <div
      className={styles.bar}
      data-orientation={orientation}
      role="meter"
      aria-label="Evaluation"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(white)}
      aria-valuetext={label ?? 'No evaluation yet'}
    >
      <div className={styles.white} style={{ blockSize: `${white}%` }} />
      <div className={styles.midline} aria-hidden="true" />
      {label && (
        <span className={whiteAhead ? styles.labelWhite : styles.labelBlack} aria-hidden="true">
          {label.replace('+', '')}
        </span>
      )}
    </div>
  )
}
