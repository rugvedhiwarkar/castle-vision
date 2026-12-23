import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { ENDGAMES_PATH } from '../paths'
import { isCorrect } from './drills'
import type { DrillAnswer } from './useDrillRun'
import styles from './DrillSummary.module.css'

/** The end of a drill session: the score, and each answer in a word. */
interface DrillSummaryProps {
  answers: readonly DrillAnswer[]
  /** Offers another session (another ten drills, or the test again). */
  again?: { label: string; onClick: () => void }
  backTo?: string
}

export function DrillSummary({ answers, again, backTo = ENDGAMES_PATH }: DrillSummaryProps) {
  const right = answers.filter(({ verdict }) => isCorrect(verdict)).length
  return (
    <section className={styles.summary} aria-label="Results">
      <p className={styles.score}>
        {right} of {answers.length} right
      </p>
      <ol className={styles.list}>
        {answers.map(({ ending, verdict }, index) => (
          // Answers have no identity beyond their order in the session.
          // oxlint-disable-next-line react/no-array-index-key
          <li key={index} className={isCorrect(verdict) ? styles.right : styles.wrong}>
            {index + 1}. {ending.title}:{' '}
            {verdict.kind === 'best'
              ? 'right'
              : verdict.kind === 'slower'
                ? 'right, but slower'
                : verdict.kind === 'too-slow'
                  ? 'far too slow'
                  : 'missed'}
          </li>
        ))}
      </ol>
      <div className={styles.actions}>
        {again && (
          <Button variant="primary" onClick={again.onClick}>
            {again.label}
          </Button>
        )}
        <ButtonLink to={backTo}>Back to endgames</ButtonLink>
      </div>
    </section>
  )
}
