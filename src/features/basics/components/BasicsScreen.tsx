import type { ReactNode } from 'react'
import { ArrowLeft, Check, RotateCcw, SkipForward, ThumbsDown, ThumbsUp } from 'lucide-react'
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
import { squaresAnswer } from '../exercises'
import type { BasicsRun } from '../useBasicsRun'
import { remarkFor, waitingRemark } from '../words'

interface BasicsScreenProps {
  run: BasicsRun
  title: string
  back: { to: string; label: string }
  /** Shown in place of the board once every exercise is answered. */
  summary: ReactNode
}

const OUTCOME_LABELS = { right: 'Right', playable: 'Done', miss: 'Not quite' } as const

/** A session of the beginners' exercises: the board, the task, the coach's word and the answer buttons. */
export function BasicsScreen({ run, title, back, summary }: BasicsScreenProps) {
  const { phase, board, exercise } = run
  const finished = phase.kind === 'finished' || !exercise || !board
  const last = run.index + 1 >= run.total
  const next = () => run.act({ type: 'next' })
  useNextKey(next, phase.kind === 'answered')

  let status: string
  let tone: 'neutral' | 'success' | 'danger' = 'neutral'
  if (finished) {
    status = 'Done'
    tone = 'success'
  } else if (phase.kind === 'answered') {
    status = OUTCOME_LABELS[phase.outcome]
    tone = phase.outcome === 'miss' ? 'danger' : 'success'
  } else status = exercise.prompt

  const remark = finished
    ? ''
    : phase.kind === 'answered'
      ? remarkFor(exercise, phase.outcome, phase.detail)
      : waitingRemark(exercise)
  const turn = board?.orientation ?? 'white'
  const several = exercise?.kind === 'squares' && squaresAnswer(exercise).length > 1

  return (
    <div className={styles.layout}>
      <div className={screen.stage}>
        <p className={cx(styles.status, styles[tone])} aria-live="polite">
          <span className={cx(styles.turn, turn === 'white' ? styles.white : styles.black)} aria-hidden />
          {status}
        </p>
        {finished ? (
          summary
        ) : (
          <Chessboard
            resizable
            fen={board.fen}
            orientation={board.orientation}
            turnColor={board.turnColor}
            check={board.check}
            lastMove={board.lastMove}
            movable={board.movable}
            highlights={board.highlights}
            shapes={board.shapes}
            revision={run.revision}
            onMove={run.move}
            onSquareSelect={board.selecting ? (square) => run.act({ type: 'tap', square }) : undefined}
            label={`${title}: ${exercise.prompt}`}
            overlay={
              run.pendingPromotion && (
                <PromotionPicker color={turn} onSelect={run.promote} onCancel={run.cancelPromotion} />
              )
            }
          />
        )}
      </div>

      <aside className={styles.panel}>
        <header className={styles.header}>
          <Link to={back.to} className={styles.back}>
            <ArrowLeft size={16} aria-hidden="true" />
            {back.label}
          </Link>
          <h1 className={styles.title}>{title}</h1>
        </header>

        <section className={styles.coach} aria-labelledby="basics-coach">
          <div className={styles.coachHeader}>
            <CoachPortrait speaking={false} className={styles.portrait} />
            <h2 id="basics-coach" className={styles.coachName}>
              {COACH.name}
            </h2>
          </div>
          <p className={styles.remark} aria-live="polite">
            {finished ? 'That’s the set. Look over your results.' : remark}
          </p>
        </section>

        {!finished && (
          <p className={styles.progress}>
            Exercise {run.index + 1} of {run.total}
            {(exercise.kind === 'reach' || exercise.kind === 'capture') &&
              ` · ${run.moves} ${run.moves === 1 ? 'move' : 'moves'}`}
          </p>
        )}

        {!finished && (
          <ActionBar
            label="Exercise controls"
            start={
              phase.kind === 'playing' &&
              (exercise.kind === 'reach' || exercise.kind === 'capture') &&
              run.moves > 0 && (
                <Button onClick={() => run.act({ type: 'restart' })}>
                  <RotateCcw size={16} aria-hidden="true" />
                  Start again
                </Button>
              )
            }
          >
            {phase.kind === 'playing' && exercise.kind === 'yesno' && (
              <>
                <Button variant="primary" onClick={() => run.act({ type: 'choose', answer: true })}>
                  <ThumbsUp size={16} aria-hidden="true" />
                  Yes
                </Button>
                <Button variant="primary" onClick={() => run.act({ type: 'choose', answer: false })}>
                  <ThumbsDown size={16} aria-hidden="true" />
                  No
                </Button>
              </>
            )}
            {phase.kind === 'playing' && several && (
              <Button
                variant="primary"
                onClick={() => run.act({ type: 'check' })}
                disabled={run.tapped.length === 0}
              >
                <Check size={16} aria-hidden="true" />
                Check
              </Button>
            )}
            {phase.kind === 'answered' && (
              <Button variant="primary" onClick={next} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
                <SkipForward size={16} aria-hidden="true" />
                {last ? 'See the results' : 'Next'}
                <KeyHint>Enter</KeyHint>
              </Button>
            )}
          </ActionBar>
        )}
      </aside>
    </div>
  )
}
