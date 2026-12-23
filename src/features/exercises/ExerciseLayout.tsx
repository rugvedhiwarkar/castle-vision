import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { useBesideBoard } from '@/components/ui/useBesideBoard'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import { COACH } from '@/features/coach/persona'
import type { Color } from '@/lib/chess/square'
import { cx } from '@/lib/cx'
import styles from './ExerciseLayout.module.css'

interface ExerciseStatus {
  text: string
  tone: 'neutral' | 'success' | 'danger'
  turn: Color
}

interface ExerciseLayoutProps {
  title: string
  back: { to: string; label: string }
  /** The rule or aim, under the title. */
  goal?: ReactNode
  /** Smaller print under the goal. */
  note?: ReactNode
  /** The question, then its verdict. Left out when the board says it itself. */
  status?: ExerciseStatus
  /** What the coach says. */
  remark: string
  speaking?: boolean
  progress?: ReactNode
  /** Facts about the position, such as the development counter. */
  facts?: ReactNode
  /** The ActionBar. */
  actions: ReactNode
  /** The board, or the results in its place. */
  children: ReactNode
}

/** An exercise on screen: the question left of the board, the coach and the buttons right of it. */
export function ExerciseLayout({
  title,
  back,
  goal,
  note,
  status,
  remark,
  speaking = false,
  progress,
  facts,
  actions,
  children,
}: ExerciseLayoutProps) {
  // On a phone the question stays right above the board, and the facts right under it.
  const beside = useBesideBoard()
  const question = status && (
    <p className={cx(styles.status, styles[status.tone])} aria-live="polite">
      <span className={cx(styles.turn, styles[status.turn])} aria-hidden="true" />
      {status.text}
    </p>
  )

  return (
    <BoardLayout
      label="Exercise"
      order={['board', 'left', 'right']}
      fill
      left={{
        label: 'Question',
        content: (
          <>
            <header className={styles.header}>
              <Link to={back.to} className={styles.back}>
                <ArrowLeft size={16} aria-hidden="true" />
                {back.label}
              </Link>
              <h1 className={styles.title}>{title}</h1>
              {goal && <p className={styles.goal}>{goal}</p>}
              {note && <p className={styles.note}>{note}</p>}
            </header>
            {beside && question}
            {beside && facts}
          </>
        ),
      }}
      right={{
        label: COACH.name,
        content: (
          <>
            <section className={styles.coach} aria-labelledby="exercise-coach">
              <div className={styles.coachHeader}>
                <CoachPortrait speaking={speaking} className={styles.portrait} />
                <h2 id="exercise-coach" className={styles.coachName}>
                  {COACH.name}
                </h2>
              </div>
              <p className={styles.remark} aria-live="polite">
                {remark}
              </p>
            </section>
            {progress && <p className={styles.progress}>{progress}</p>}
            {actions}
          </>
        ),
      }}
    >
      {!beside && question}
      {children}
      {!beside && facts}
    </BoardLayout>
  )
}
