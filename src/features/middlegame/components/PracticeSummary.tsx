import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import styles from '@/features/endgames/drills/DrillSummary.module.css'

interface PracticeSummaryProps {
  score: string
  /** One line per position; `good` colours it. */
  lines: readonly { id: string; text: string; good: boolean }[]
  back: { to: string; label: string }
  again?: { label: string; onClick: () => void }
  next?: { to: string; label: string }
}

/** The end of a practice session: the score, and each position in a word. */
export function PracticeSummary({ score, lines, back, again, next }: PracticeSummaryProps) {
  return (
    <section className={styles.summary} aria-label="Results">
      <p className={styles.score}>{score}</p>
      <ol className={styles.list}>
        {lines.map(({ id, text, good }, index) => (
          <li key={id} className={good ? styles.right : styles.wrong}>
            {index + 1}. {text}
          </li>
        ))}
      </ol>
      <div className={styles.actions}>
        {next && (
          <ButtonLink to={next.to} variant="primary">
            {next.label}
          </ButtonLink>
        )}
        {again && (
          <Button variant={next ? 'secondary' : 'primary'} onClick={again.onClick}>
            {again.label}
          </Button>
        )}
        <ButtonLink to={back.to}>{back.label}</ButtonLink>
      </div>
    </section>
  )
}
