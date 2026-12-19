import type { ReactNode } from 'react'
import { ArrowLeft, SkipForward } from 'lucide-react'
import { Link } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import { COACH } from '@/features/coach/persona'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { useNextKey } from '@/hooks/useNextKey'
import { cx } from '@/lib/cx'
import { ENDGAMES_PATH } from '../paths'
import { drillPrompt } from '../playout/words'
import { isCorrect } from './drills'
import type { useDrillRun } from './useDrillRun'
import styles from '../pages/PlayoutPage.module.css'

interface DrillScreenProps {
  run: ReturnType<typeof useDrillRun>
  title: string
  /** Shown in place of the board once every drill is answered. */
  summary: ReactNode
}

/** A drill session on screen: the board, Viktor's word on each answer, and Next. */
export function DrillScreen({ run, title, summary }: DrillScreenProps) {
  const { phase, board, playerColor, ending } = run
  const canGoOn = phase.kind === 'answered' || phase.kind === 'error'
  useNextKey(run.next, canGoOn)
  const side = playerColor === 'white' ? 'White' : 'Black'

  let status: string
  let tone: 'neutral' | 'success' | 'danger' = 'neutral'
  switch (phase.kind) {
    case 'loading':
      status = 'Setting up a position…'
      break
    case 'player':
      status = ending ? `${side} to move: ${drillPrompt(ending.goal)}` : ''
      break
    case 'judging':
      status = `${COACH.name} is looking…`
      break
    case 'answered':
      status = isCorrect(phase.verdict) ? 'Correct' : 'Not quite'
      tone = isCorrect(phase.verdict) ? 'success' : 'danger'
      break
    case 'finished':
      status = 'Done'
      tone = 'success'
      break
    case 'error':
      status = phase.message
      tone = 'danger'
      break
  }

  const last = run.index + 1 >= run.total

  return (
    <div className={styles.layout}>
      <div className={styles.stage}>
        <p className={cx(styles.status, styles[tone])} aria-live="polite">
          <span
            className={cx(styles.turn, playerColor === 'white' ? styles.white : styles.black)}
            aria-hidden
          />
          {status}
        </p>
        {phase.kind === 'finished' ? (
          summary
        ) : (
          <Chessboard
            resizable
            fen={board.fen ?? undefined}
            orientation={playerColor}
            turnColor={board.turnColor}
            check={board.check}
            lastMove={board.lastMove}
            movable={board.movable}
            highlights={board.highlights}
            shapes={board.shapes}
            revision={board.revision}
            onMove={run.move}
            label={`${title} drill, ${side} to play`}
            overlay={
              run.pendingPromotion && (
                <PromotionPicker color={playerColor} onSelect={run.promote} onCancel={run.cancelPromotion} />
              )
            }
          />
        )}
      </div>

      <aside className={styles.panel}>
        <header className={styles.header}>
          <Link to={ENDGAMES_PATH} className={styles.back}>
            <ArrowLeft size={16} aria-hidden="true" />
            Endgames
          </Link>
          <h1 className={styles.title}>{title}</h1>
          {ending && phase.kind !== 'finished' && <p className={styles.goal}>{ending.title}</p>}
        </header>

        <section className={styles.coach} aria-labelledby="drill-coach">
          <div className={styles.coachHeader}>
            <CoachPortrait speaking={phase.kind === 'judging'} className={styles.portrait} />
            <h2 id="drill-coach" className={styles.coachName}>
              {COACH.name}
            </h2>
          </div>
          <p className={styles.remark} aria-live="polite">
            {phase.kind === 'player' && !run.remark
              ? 'Find the move. One move is all I ask.'
              : run.remark || '…'}
          </p>
        </section>

        {phase.kind !== 'finished' && (
          <p className={styles.progress}>
            Position {Math.min(run.index + 1, run.total)} of {run.total}
          </p>
        )}

        <ActionBar label="Drill controls">
          {canGoOn && (
            <Button variant="primary" onClick={run.next} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
              <SkipForward size={16} aria-hidden="true" />
              {phase.kind === 'error' ? 'Try again' : last ? 'See the results' : 'Next position'}
              <KeyHint>Enter</KeyHint>
            </Button>
          )}
        </ActionBar>
      </aside>
    </div>
  )
}
