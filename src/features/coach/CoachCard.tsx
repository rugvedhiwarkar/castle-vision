import { Sparkles } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import { formatDate } from '@/lib/format'
import type { Commentary } from './useCommentary'
import { coachModelLabel } from './persistence'
import styles from './CoachCard.module.css'
import { COACH } from '@/features/coach/persona'

const modelLabel = coachModelLabel

/** The coach's commentary, with the way to have Claude write it (or write it again). */
export function CoachCard({ title, commentary }: { title: string; commentary: Commentary }) {
  const { text, state, canAsk, ask } = commentary
  const writing = state.phase === 'writing'
  return (
    <section className={styles.card} aria-labelledby="coach-title" aria-busy={writing}>
      <div className={styles.header}>
        <CoachPortrait speaking={writing} className={styles.portrait} />
        <div>
          <h2 id="coach-title" className={styles.title}>
            {title}
          </h2>
          <p className={styles.meta}>
            {state.phase === 'ai'
              ? `Written by ${modelLabel(state.model)} from Stockfish’s analysis · ${formatDate(state.at)}`
              : writing
                ? `${COACH.name} is writing…`
                : 'From Stockfish’s analysis'}
          </p>
        </div>
      </div>

      <div className={styles.text} aria-live="polite">
        {text.split(/\n{2,}/).map((paragraph, index) => (
          // Paragraphs have no identity beyond their order in this text.
          // oxlint-disable-next-line react/no-array-index-key
          <p key={index}>{paragraph}</p>
        ))}
        {writing && text === '' && <p className={styles.meta}>Thinking it through…</p>}
      </div>

      {state.phase === 'error' && (
        <p className={styles.error} role="alert">
          {state.message}
        </p>
      )}

      {canAsk ? (
        <Button onClick={ask} disabled={writing}>
          <Sparkles size={16} aria-hidden="true" />
          {state.phase === 'ai' ? 'Write it again' : `Ask ${COACH.name}`}
        </Button>
      ) : (
        <p className={styles.meta}>
          Add an AI key (Gemini is free to start) in <Link to="/preferences#coach">Preferences</Link> to have{' '}
          {COACH.name} write this for you.
        </p>
      )}
    </section>
  )
}
