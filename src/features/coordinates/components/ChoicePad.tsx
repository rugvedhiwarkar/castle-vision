import { cx } from '@/lib/cx'
import styles from './ChoicePad.module.css'

const SLOTS = [1, 2, 3, 4] as const

interface ChoicePadProps {
  /** The options to pick from; empty until a round is running. */
  options: readonly string[]
  answer: string | null
  /** A miss is being shown: `chosen` was picked (if anything was) and `answer` was right. */
  revealing: boolean
  chosen: string | null
  onChoose: (option: string) => void
}

/** Buttons for a multiple-choice answer, also answered with the number keys. */
export function ChoicePad({ options, answer, revealing, chosen, onChoose }: ChoicePadProps) {
  if (options.length === 0) {
    return (
      <div className={styles.pad} aria-hidden="true">
        {SLOTS.map((slot) => (
          <button key={slot} type="button" className={styles.choice} disabled tabIndex={-1}>
            ··
          </button>
        ))}
      </div>
    )
  }

  return (
    <div role="group" aria-label="Possible answers" className={styles.pad}>
      {options.map((option, index) => (
        <button
          key={option}
          type="button"
          className={cx(
            styles.choice,
            revealing && option === answer && styles.correct,
            revealing && option === chosen && option !== answer && styles.wrong,
          )}
          disabled={revealing}
          onClick={() => onChoose(option)}
        >
          <kbd className={styles.key}>{index + 1}</kbd>
          {option}
        </button>
      ))}
    </div>
  )
}
