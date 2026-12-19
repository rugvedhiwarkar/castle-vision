import type { Color } from '@/lib/chess/square'
import { cx } from '@/lib/cx'
import { CLASSIFICATIONS, CLASSIFICATION_LABELS } from '../classification'
import type { GameReview } from '../review'
import type { PhaseMark } from '../reviewSteps'
import { MoveMark } from './MoveMark'
import styles from './MarkSummary.module.css'

const SIDES = ['white', 'black'] as const

const PHASE_LABELS = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' } as const

interface MarkSummaryProps {
  review: GameReview
  names: Record<Color, string>
  you: Color | null
  /** Each side's mark for the opening, middlegame and endgame. */
  phases: Record<Color, readonly PhaseMark[]>
  /** Each side's game rating, once Maia has estimated it. */
  ratings: Record<Color, number | null> | null
}

/** Each side's accuracy, how many moves earned each mark, game rating and phase marks, side by side. */
export function MarkSummary({ review, names, you, phases, ratings }: MarkSummaryProps) {
  return (
    <table className={styles.table}>
      <caption className="visually-hidden">Accuracy and move marks for each side</caption>
      <thead>
        <tr>
          <td />
          {SIDES.map((color) => (
            <th key={color} scope="col" className={cx(styles.player, you === color && styles.you)}>
              <span className={styles.name}>
                {names[color]}
                {you === color && ' (you)'}
              </span>
              <span className={styles.accuracy}>
                {review.accuracy[color] === null ? '—' : `${Math.round(review.accuracy[color])}%`}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {CLASSIFICATIONS.map((mark) => {
          const empty = SIDES.every((color) => review.classifications[color][mark] === 0)
          return (
            <tr key={mark} className={cx(empty && styles.empty)}>
              <th scope="row">
                <span className={styles.label}>
                  <MoveMark mark={mark} decorative />
                  {CLASSIFICATION_LABELS[mark]}
                </span>
              </th>
              {SIDES.map((color) => (
                <td key={color} className={styles.count}>
                  {review.classifications[color][mark]}
                </td>
              ))}
            </tr>
          )
        })}
      </tbody>
      <tbody className={styles.extra}>
        {ratings && (
          <tr>
            <th scope="row">Game rating</th>
            {SIDES.map((color) => (
              <td key={color} className={styles.rating}>
                {ratings[color] ?? '—'}
              </td>
            ))}
          </tr>
        )}
        {phases.white.map(({ phase }, index) => (
          <tr key={phase}>
            <th scope="row">{PHASE_LABELS[phase]}</th>
            {SIDES.map((color) => {
              const entry = phases[color][index]
              return (
                <td key={color}>
                  {entry?.mark && entry.accuracy !== null ? (
                    <span className={styles.label}>
                      <MoveMark mark={entry.mark} />
                      <span className={styles.phaseAccuracy}>{Math.round(entry.accuracy)}%</span>
                    </span>
                  ) : (
                    <span className={styles.none}>—</span>
                  )}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
