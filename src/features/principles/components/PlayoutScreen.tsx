import type { ReactNode } from 'react'
import { ArrowLeft, Flag, Lightbulb, RotateCcw, Undo2 } from 'lucide-react'
import { Link } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import { COACH } from '@/features/coach/persona'
import styles from '@/features/endgames/pages/PlayoutPage.module.css'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { useNextKey } from '@/hooks/useNextKey'
import { cx } from '@/lib/cx'
import type { Color } from '@/lib/chess/square'
import type { BoutGrade } from '../playout'
import type { useOpeningPlayout } from '../useOpeningPlayout'
import screen from './PracticeScreen.module.css'

const GRADE_LABELS: Record<BoutGrade, string> = { clean: 'Clean', solved: 'Solved', missed: 'Missed' }

interface PlayoutScreenProps {
  playout: ReturnType<typeof useOpeningPlayout>
  side: Color
  title: string
  goal: string
  /** A line under the goal. */
  note?: ReactNode
  back: { to: string; label: string }
  moveLimit: number
  boardLabel: string
  belowBoard?: ReactNode
}

/** A play-out against Maia on screen: the board, the coach's word and the retry buttons. */
export function PlayoutScreen({
  playout,
  side,
  title,
  goal,
  note,
  back,
  moveLimit,
  boardLabel,
  belowBoard,
}: PlayoutScreenProps) {
  const { phase, board, engineStatus } = playout

  let status: string
  let tone: 'neutral' | 'success' | 'danger' = 'neutral'
  switch (phase.kind) {
    case 'loading':
      status =
        engineStatus.phase === 'loading'
          ? `Loading Maia… ${Math.round((engineStatus.loaded / Math.max(1, engineStatus.total)) * 100)}%`
          : 'Setting up the board…'
      break
    case 'player':
      status = `Your move (${side})`
      break
    case 'checking':
      status = `${COACH.name} is looking…`
      break
    case 'opponent':
      status = 'Maia is thinking…'
      break
    case 'stopped':
      status = phase.verdict.kind === 'stop-rule' ? 'That breaks a rule' : 'That loses material'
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
  const over = phase.kind === 'finished' || phase.kind === 'error'
  // Enter and → press the primary action: try the stopped move again, or start a new game once over.
  useNextKey(phase.kind === 'stopped' ? playout.retry : playout.restart, over || phase.kind === 'stopped')

  return (
    <div className={styles.layout}>
      <div className={screen.stage}>
        <p className={cx(styles.status, styles[tone])} aria-live="polite">
          <span className={cx(styles.turn, side === 'white' ? styles.white : styles.black)} aria-hidden />
          {status}
        </p>
        <Chessboard
          resizable
          fen={board.fen}
          orientation={side}
          turnColor={board.turnColor}
          check={board.check}
          lastMove={board.lastMove}
          movable={board.movable}
          highlights={board.highlights}
          shapes={board.shapes}
          revision={board.revision}
          onMove={playout.move}
          label={boardLabel}
          overlay={
            playout.pendingPromotion && (
              <PromotionPicker color={side} onSelect={playout.promote} onCancel={playout.cancelPromotion} />
            )
          }
        />
        {belowBoard}
      </div>

      <aside className={styles.panel}>
        <header className={styles.header}>
          <Link to={back.to} className={styles.back}>
            <ArrowLeft size={16} aria-hidden="true" />
            {back.label}
          </Link>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.goal}>{goal}</p>
          {note}
        </header>

        <section className={styles.coach} aria-labelledby="playout-coach">
          <div className={styles.coachHeader}>
            <CoachPortrait speaking={phase.kind === 'checking'} className={styles.portrait} />
            <h2 id="playout-coach" className={styles.coachName}>
              {COACH.name}
            </h2>
          </div>
          <p className={styles.remark} aria-live="polite">
            {playout.remark || (phase.kind === 'player' ? 'Your move.' : '…')}
          </p>
        </section>

        <p className={styles.progress}>
          Your moves: {playout.playerMoves} of {moveLimit}
          {playout.stops > 0 ? ` · stops ${playout.stops}` : ''}
        </p>

        <ActionBar
          label="Play-out controls"
          start={
            <>
              {!over && (
                <Button onClick={playout.giveUp} disabled={phase.kind === 'loading'}>
                  <Flag size={16} aria-hidden="true" />
                  Give up
                </Button>
              )}
              {phase.kind === 'stopped' && phase.better && (
                <Button onClick={playout.showBetter}>
                  <Lightbulb size={16} aria-hidden="true" />
                  Show a good move
                </Button>
              )}
            </>
          }
        >
          {phase.kind === 'stopped' && (
            <Button variant="primary" onClick={playout.retry} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
              <Undo2 size={16} aria-hidden="true" />
              Try again
              <KeyHint>Enter</KeyHint>
            </Button>
          )}
          {over && (
            <Button variant="primary" onClick={playout.restart} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
              <RotateCcw size={16} aria-hidden="true" />
              New game
              <KeyHint>Enter</KeyHint>
            </Button>
          )}
        </ActionBar>
      </aside>
    </div>
  )
}
