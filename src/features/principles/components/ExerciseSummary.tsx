import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import styles from '@/features/endgames/drills/DrillSummary.module.css'
import { principleById } from '../catalogue'
import type { ExerciseAnswer } from '../useExerciseRun'

interface ExerciseSummaryProps {
  answers: readonly ExerciseAnswer[]
  back: { to: string; label: string }
  /** Offers another session. */
  again?: { label: string; onClick: () => void }
  /** The next step, such as the play-out after a chapter's exercises. */
  next?: { to: string; label: string }
}

const WORDS = { right: 'right', playable: 'playable', miss: 'missed' } as const

/** The end of an exercise session: the score, and each answer in a word. */
export function ExerciseSummary({ answers, back, again, next }: ExerciseSummaryProps) {
  const right = answers.filter(({ outcome }) => outcome === 'right').length
  const playable = answers.filter(({ outcome }) => outcome === 'playable').length
  return (
    <section className={styles.summary} aria-label="Results">
      <p className={styles.score}>
        {right} of {answers.length} right
        {playable > 0 ? `, ${playable} playable` : ''}
      </p>
      <ol className={styles.list}>
        {answers.map(({ exercise, outcome }, index) => (
          <li key={exercise.id} className={outcome === 'miss' ? styles.wrong : styles.right}>
            {index + 1}. {principleById(exercise.principles[0] ?? 'centre-pawn').title}: {WORDS[outcome]}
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
