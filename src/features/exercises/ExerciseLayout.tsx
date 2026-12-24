import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { FocusBar } from '@/components/ui/FocusBar'
import { useCompactShell } from '@/components/ui/focusBarSlot'
import { useBesideBoard } from '@/components/ui/useBesideBoard'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import { COACH } from '@/features/coach/persona'
import { useMediaQuery } from '@/hooks/useMediaQuery'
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
  /** How far along: a sentence, and the same in a few characters for a phone's bar. */
  progress?: ReactNode
  shortProgress?: string | false
  /** Facts about the position, such as the development counter. */
  facts?: ReactNode
  /** The ActionBar. */
  actions: ReactNode
  /** The board, or the results in its place. */
  children: ReactNode
}

/** Where BoardLayout puts everything in one column; keep in step with BoardLayout.module.css. */
const ONE_COLUMN = '(max-width: 760px)'

/**
 * An exercise on screen: the question left of the board, the coach and the buttons right of it. On a phone the coach
 * talks over the board and everything fits one screen, under a bar with the title.
 */
export function ExerciseLayout({
  title,
  back,
  goal,
  note,
  status,
  remark,
  speaking = false,
  progress,
  shortProgress,
  facts,
  actions,
  children,
}: ExerciseLayoutProps) {
  // In one column the question stays right above the board, and the facts right under it. With a panel beside the
  // board the question goes there: a phone on its side has no height to spare.
  const beside = useBesideBoard()
  const compact = useCompactShell()
  const oneColumn = useMediaQuery(ONE_COLUMN)
  const question = status && (
    <p className={cx(styles.status, styles[status.tone])} aria-live="polite">
      <span className={cx(styles.turn, styles[status.turn])} aria-hidden="true" />
      {status.text}
    </p>
  )

  const aim = (
    <>
      {goal && <p className={styles.goal}>{goal}</p>}
      {note && <p className={styles.note}>{note}</p>}
    </>
  )

  return (
    <>
      <FocusBar back={back} title={title} progress={shortProgress} />
      <BoardLayout
        label="Exercise"
        order={compact ? ['right', 'board', 'left'] : ['board', 'left', 'right']}
        fill
        phone="screen"
        left={{
          label: 'Question',
          content: (
            <>
              {!compact && (
                <header className={styles.header}>
                  <Link to={back.to} className={styles.back}>
                    <ArrowLeft size={16} aria-hidden="true" />
                    {back.label}
                  </Link>
                  <h1 className={styles.title}>{title}</h1>
                  {aim}
                </header>
              )}
              {beside && question}
              {beside && facts}
            </>
          ),
        }}
        right={{
          label: COACH.name,
          content: (
            <>
              {!beside && !oneColumn && question}
              <section className={styles.coach} aria-labelledby="exercise-coach">
                <div className={styles.coachHeader}>
                  <CoachPortrait speaking={speaking} className={styles.portrait} />
                  <h2 id="exercise-coach" className={styles.coachName}>
                    {COACH.name}
                  </h2>
                </div>
                <div className={styles.words}>
                  {compact && aim}
                  <p className={styles.remark} aria-live="polite">
                    {remark}
                  </p>
                </div>
              </section>
              {progress && !(compact && shortProgress) && <p className={styles.progress}>{progress}</p>}
              {actions}
            </>
          ),
        }}
      >
        {oneColumn && question}
        {children}
        {!beside && facts}
      </BoardLayout>
    </>
  )
}
