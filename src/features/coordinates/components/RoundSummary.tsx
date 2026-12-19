import type { RoundResult } from '../model'
import { hasPassedStep, PATH_PASS_MARK, PATH_QUESTIONS, stepById } from '../path'
import { accuracy, isNewPersonalBest, secondsPerSquare } from '../stats'
import styles from './RoundSummary.module.css'

interface RoundSummaryProps {
  result: RoundResult
  previousBest: number | null
}

export function RoundSummary({ result, previousBest }: RoundSummaryProps) {
  const pace = secondsPerSquare(result)
  const hitRate = accuracy(result)

  return (
    <section className={styles.summary} aria-label="Round summary">
      {isNewPersonalBest(result, previousBest) && <p className={styles.badge}>New personal best</p>}
      {result.step !== null && (
        <p className={styles.badge}>
          {hasPassedStep(result.correct)
            ? `${stepById(result.step).title} passed`
            : `${result.correct} of ${PATH_QUESTIONS}: ${PATH_PASS_MARK} needed to pass`}
        </p>
      )}
      <dl className={styles.metrics}>
        <div>
          <dt>Correct</dt>
          <dd>{result.correct}</dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd>{hitRate === null ? '—' : `${hitRate}%`}</dd>
        </div>
        <div>
          <dt>Pace</dt>
          <dd>{pace === null ? '—' : `${pace.toFixed(1)}s`}</dd>
        </div>
      </dl>
    </section>
  )
}
