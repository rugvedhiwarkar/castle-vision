import { Check, Lock } from 'lucide-react'
import { cx } from '@/lib/cx'
import { isStepOpen, PATH_PASS_MARK, PATH_QUESTIONS, PATH_STEPS, type PathStepId } from '../path'
import styles from './PathPanel.module.css'

interface PathPanelProps {
  passed: readonly PathStepId[]
  /** Starts unfolded for someone new to the trainer. */
  startOpen: boolean
  onStart: (id: PathStepId) => void
}

/** The beginner path: short steps that build up the board, each opening the next. */
export function PathPanel({ passed, startOpen, onStart }: PathPanelProps) {
  return (
    <details className={styles.panel} open={startOpen}>
      <summary className={styles.summary}>
        Beginner path
        <span className={styles.count}>
          {passed.length} of {PATH_STEPS.length}
        </span>
      </summary>
      <p className={styles.note}>
        Each step is {PATH_QUESTIONS} questions. Get {PATH_PASS_MARK} right to open the next one.
      </p>
      <ol className={styles.steps}>
        {PATH_STEPS.map((step) => {
          const done = passed.includes(step.id)
          const open = isStepOpen(step.id, passed)
          return (
            <li key={step.id}>
              <button
                type="button"
                className={cx(styles.step, done && styles.done)}
                disabled={!open}
                onClick={() => onStart(step.id)}
              >
                <span className={styles.mark} aria-hidden="true">
                  {done ? <Check size={15} /> : open ? null : <Lock size={13} />}
                </span>
                <span className={styles.text}>
                  <span className={styles.title}>{step.title}</span>
                  <span className={styles.detail}>{step.detail}</span>
                </span>
                <span className="visually-hidden">{done ? ' (passed)' : open ? '' : ' (locked)'}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </details>
  )
}
