import { ArrowLeft, RotateCcw, SkipForward, Undo2 } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router'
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
import { endingById, goalText, type Ending } from '../catalogue'
import { ENDGAMES_PATH } from '../paths'
import { cleanSlack, type Grade } from '../playout/judge'
import { usePlayout } from '../playout/usePlayout'
import styles from './PlayoutPage.module.css'

const GRADE_LABELS: Record<Grade, string> = { clean: 'Clean', solved: 'Solved', missed: 'Missed' }

/** `/endgames/:endingId`: one ending, played out position after position. */
export function PlayoutPage() {
  const { endingId = '' } = useParams()
  const ending = endingById(endingId)
  if (!ending) return <Navigate to={ENDGAMES_PATH} replace />
  return <Playout key={ending.id} ending={ending} />
}

function Playout({ ending }: { ending: Ending }) {
  const playout = usePlayout(ending)
  const { phase, board, playerColor, par } = playout
  const over = phase.kind === 'finished' || phase.kind === 'error'
  // Enter and → press the primary action: try the mistake again, or go on once the position is over.
  useNextKey(phase.kind === 'mistake' ? playout.retry : playout.next, over || phase.kind === 'mistake')
  const side = playerColor === 'white' ? 'White' : 'Black'

  let status: string
  let tone: 'neutral' | 'success' | 'danger' = 'neutral'
  switch (phase.kind) {
    case 'loading':
      status = 'Setting up a position…'
      break
    case 'player':
      status = `${side} to move: ${goalText(ending.goal).toLowerCase()}`
      break
    case 'thinking':
      status = `${COACH.name} is thinking…`
      break
    case 'mistake':
      status = 'That throws the result away'
      tone = 'danger'
      break
    case 'finished':
      status = GRADE_LABELS[phase.grade]
      tone = phase.grade === 'missed' ? 'danger' : 'success'
      break
    case 'error':
      status = phase.message
      tone = 'danger'
      break
  }

  const progress =
    ending.goal.kind === 'hold'
      ? `Your moves: ${playout.playerMoves} of ${ending.goal.moves}`
      : `Your moves: ${playout.playerMoves}${par === null ? '' : ` · par ${par}, Clean within ${par + cleanSlack(par)}`}`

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
          onMove={playout.move}
          label={`${ending.title}, ${side} to play`}
          overlay={
            playout.pendingPromotion && (
              <PromotionPicker
                color={playerColor}
                onSelect={playout.promote}
                onCancel={playout.cancelPromotion}
              />
            )
          }
        />
      </div>

      <aside className={styles.panel}>
        <header className={styles.header}>
          <Link to={ENDGAMES_PATH} className={styles.back}>
            <ArrowLeft size={16} aria-hidden="true" />
            Endgames
          </Link>
          <h1 className={styles.title}>{ending.title}</h1>
          <p className={styles.goal}>{goalText(ending.goal)}</p>
        </header>

        <section className={styles.coach} aria-labelledby="playout-coach">
          <div className={styles.coachHeader}>
            <CoachPortrait speaking={phase.kind === 'thinking'} className={styles.portrait} />
            <h2 id="playout-coach" className={styles.coachName}>
              {COACH.name}
            </h2>
          </div>
          <p className={styles.remark} aria-live="polite">
            {playout.remark || 'One moment…'}
          </p>
        </section>

        <p className={styles.progress}>{progress}</p>

        <ActionBar
          label="Play-out controls"
          start={
            <>
              <Button onClick={playout.again} disabled={phase.kind === 'loading'}>
                <RotateCcw size={16} aria-hidden="true" />
                Start again
              </Button>
              {!over && (
                <Button onClick={playout.next} disabled={phase.kind === 'loading'}>
                  <SkipForward size={16} aria-hidden="true" />
                  New position
                </Button>
              )}
            </>
          }
        >
          {phase.kind === 'mistake' && (
            <Button variant="primary" onClick={playout.retry} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
              <Undo2 size={16} aria-hidden="true" />
              Try again
              <KeyHint>Enter</KeyHint>
            </Button>
          )}
          {over && (
            <Button variant="primary" onClick={playout.next} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
              <SkipForward size={16} aria-hidden="true" />
              Next position
              <KeyHint>Enter</KeyHint>
            </Button>
          )}
        </ActionBar>
      </aside>
    </div>
  )
}
