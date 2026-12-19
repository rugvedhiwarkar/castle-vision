import type { ReactNode } from 'react'
import { ArrowLeft, Lightbulb, SkipForward } from 'lucide-react'
import { Link } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import { COACH } from '@/features/coach/persona'
import styles from '@/features/endgames/pages/PlayoutPage.module.css'
import screen from '@/features/principles/components/PracticeScreen.module.css'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { useNextKey } from '@/hooks/useNextKey'
import { cx } from '@/lib/cx'
import type { ScoredExercise, ScoredRun, ScoredVerdict } from './useScoredRun'

interface ScoredExerciseScreenProps<E extends ScoredExercise, V extends ScoredVerdict> {
  run: ScoredRun<E, V>
  title: string
  back: { to: string; label: string }
  /** The question above the board. */
  prompt: string
  /** The rule or idea, under the title; absent to keep a review from naming it. */
  goal?: string | null
  /** What the coach says before the answer, without and with a hint. */
  coachIdle: string
  coachHinted: string
  /** Shown under the board. */
  belowBoard?: ReactNode
  /** Shown in place of the board once every exercise is answered. */
  summary: ReactNode
  /** Replace the counter and the last button, when this run is one step of a longer session. */
  progress?: string
  nextLabel?: string
}

const OUTCOME_LABELS = { right: 'Right', playable: 'Playable', miss: 'Not quite' } as const

/** An exercise session on screen: the board, the question, a hint on request and the coach's word. */
export function ScoredExerciseScreen<E extends ScoredExercise, V extends ScoredVerdict>({
  run,
  title,
  back,
  prompt,
  goal,
  coachIdle,
  coachHinted,
  belowBoard,
  summary,
  progress,
  nextLabel,
}: ScoredExerciseScreenProps<E, V>) {
  const { phase, board, playerColor } = run
  useNextKey(run.next, phase.kind === 'answered')
  const side = playerColor === 'white' ? 'White' : 'Black'

  let status: string
  let tone: 'neutral' | 'success' | 'danger' = 'neutral'
  switch (phase.kind) {
    case 'player':
      status = `${side} to move: ${prompt}`
      break
    case 'answered':
      // A good move found with a hint counts as a miss, but it was still a good move.
      status =
        phase.outcome === 'miss' && phase.verdict.kind !== 'miss'
          ? `${OUTCOME_LABELS[phase.verdict.kind]}, with a hint`
          : OUTCOME_LABELS[phase.outcome]
      tone = phase.verdict.kind === 'miss' ? 'danger' : phase.outcome === 'miss' ? 'neutral' : 'success'
      break
    case 'finished':
      status = 'Done'
      tone = 'success'
      break
  }

  const last = run.index + 1 >= run.total

  return (
    <div className={styles.layout}>
      <div className={screen.stage}>
        <p className={cx(styles.status, styles[tone])} aria-live="polite">
          <span
            className={cx(styles.turn, playerColor === 'white' ? styles.white : styles.black)}
            aria-hidden
          />
          {status}
        </p>
        {phase.kind === 'finished' || !board ? (
          summary
        ) : (
          <>
            <Chessboard
              resizable
              fen={board.fen}
              orientation={playerColor}
              turnColor={board.turnColor}
              check={board.check}
              lastMove={board.lastMove}
              movable={board.movable}
              highlights={board.highlights}
              shapes={board.shapes}
              revision={board.revision}
              onMove={run.move}
              label={`${title}, ${side} to play`}
              overlay={
                run.pendingPromotion && (
                  <PromotionPicker
                    color={playerColor}
                    onSelect={run.promote}
                    onCancel={run.cancelPromotion}
                  />
                )
              }
            />
            {belowBoard}
          </>
        )}
      </div>

      <aside className={styles.panel}>
        <header className={styles.header}>
          <Link to={back.to} className={styles.back}>
            <ArrowLeft size={16} aria-hidden="true" />
            {back.label}
          </Link>
          <h1 className={styles.title}>{title}</h1>
          {goal && phase.kind !== 'finished' && <p className={styles.goal}>{goal}</p>}
        </header>

        <section className={styles.coach} aria-labelledby="exercise-coach">
          <div className={styles.coachHeader}>
            <CoachPortrait speaking={false} className={styles.portrait} />
            <h2 id="exercise-coach" className={styles.coachName}>
              {COACH.name}
            </h2>
          </div>
          <p className={styles.remark} aria-live="polite">
            {phase.kind === 'player' ? (run.hinted ? coachHinted : coachIdle) : run.remark || '…'}
          </p>
        </section>

        {phase.kind !== 'finished' && (
          <p className={styles.progress}>
            {progress ?? `Position ${Math.min(run.index + 1, run.total)} of ${run.total}`}
          </p>
        )}

        <ActionBar
          label="Exercise controls"
          start={
            phase.kind === 'player' && (
              <Button onClick={run.hint} disabled={run.hinted}>
                <Lightbulb size={16} aria-hidden="true" />
                Hint
              </Button>
            )
          }
        >
          {phase.kind === 'answered' && (
            <Button variant="primary" onClick={run.next} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
              <SkipForward size={16} aria-hidden="true" />
              {nextLabel ?? (last ? 'See the results' : 'Next position')}
              <KeyHint>Enter</KeyHint>
            </Button>
          )}
        </ActionBar>
        {phase.kind === 'player' && <p className={screen.rule}>A hint counts the position as a miss.</p>}
      </aside>
    </div>
  )
}
