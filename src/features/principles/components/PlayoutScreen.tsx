import type { ReactNode } from 'react'
import { ExerciseLayout } from '@/features/exercises/ExerciseLayout'
import { Flag, Lightbulb, RotateCcw, Undo2 } from 'lucide-react'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { COACH } from '@/features/coach/persona'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { useNextKey } from '@/hooks/useNextKey'
import type { Color } from '@/lib/chess/square'
import type { BoutGrade } from '../playout'
import type { useOpeningPlayout } from '../useOpeningPlayout'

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
  facts?: ReactNode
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
  facts,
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
    <ExerciseLayout
      title={title}
      back={back}
      goal={goal}
      note={note}
      status={{ text: status, tone, turn: side }}
      remark={playout.remark || (phase.kind === 'player' ? 'Your move.' : '…')}
      speaking={phase.kind === 'checking'}
      progress={`Your moves: ${playout.playerMoves} of ${moveLimit}${playout.stops > 0 ? ` · stops ${playout.stops}` : ''}`}
      facts={facts}
      actions={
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
      }
    >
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
    </ExerciseLayout>
  )
}
