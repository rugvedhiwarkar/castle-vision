import type { ReactNode } from 'react'
import { ExerciseLayout } from '@/features/exercises/ExerciseLayout'
import { SkipForward } from 'lucide-react'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { COACH } from '@/features/coach/persona'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { useNextKey } from '@/hooks/useNextKey'
import { ENDGAMES_PATH } from '../paths'
import { drillPrompt } from '../playout/words'
import { isCorrect } from './drills'
import type { useDrillRun } from './useDrillRun'

interface DrillScreenProps {
  run: ReturnType<typeof useDrillRun>
  title: string
  /** Shown in place of the board once every drill is answered. */
  summary: ReactNode
  /** Where Back leads: the Endgames page, on the ending drilled. */
  backTo?: string
}

/** A drill session on screen: the board, Viktor's word on each answer, and Next. */
export function DrillScreen({ run, title, summary, backTo = ENDGAMES_PATH }: DrillScreenProps) {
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
    <ExerciseLayout
      title={title}
      back={{ to: backTo, label: 'Endgames' }}
      goal={phase.kind !== 'finished' && ending?.title}
      status={{ text: status, tone, turn: playerColor }}
      remark={
        phase.kind === 'player' && !run.remark ? 'Find the move. One move is all I ask.' : run.remark || '…'
      }
      speaking={phase.kind === 'judging'}
      progress={phase.kind !== 'finished' && `Position ${Math.min(run.index + 1, run.total)} of ${run.total}`}
      shortProgress={phase.kind !== 'finished' && `${Math.min(run.index + 1, run.total)}/${run.total}`}
      actions={
        <ActionBar label="Drill controls">
          {canGoOn && (
            <Button variant="primary" onClick={run.next} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
              <SkipForward size={16} aria-hidden="true" />
              {phase.kind === 'error' ? 'Try again' : last ? 'See the results' : 'Next position'}
              <KeyHint>Enter</KeyHint>
            </Button>
          )}
        </ActionBar>
      }
    >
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
    </ExerciseLayout>
  )
}
