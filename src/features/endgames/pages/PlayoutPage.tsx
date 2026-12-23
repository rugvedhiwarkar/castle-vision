import { ExerciseLayout } from '@/features/exercises/ExerciseLayout'
import { RotateCcw, SkipForward, Undo2 } from 'lucide-react'
import { Navigate, useParams } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { COACH } from '@/features/coach/persona'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { useNextKey } from '@/hooks/useNextKey'
import { endingById, goalText, type Ending } from '../catalogue'
import { ENDGAMES_PATH, endingPracticePath } from '../paths'
import { cleanSlack, type Grade } from '../playout/judge'
import { usePlayout } from '../playout/usePlayout'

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
    <ExerciseLayout
      title={ending.title}
      back={{ to: endingPracticePath(ending.id), label: 'Endgames' }}
      goal={goalText(ending.goal)}
      status={{ text: status, tone, turn: playerColor }}
      remark={playout.remark || 'One moment…'}
      speaking={phase.kind === 'thinking'}
      progress={progress}
      actions={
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
      }
    >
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
    </ExerciseLayout>
  )
}
