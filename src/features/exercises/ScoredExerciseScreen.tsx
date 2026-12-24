import type { ReactNode } from 'react'
import { ExerciseLayout } from '@/features/exercises/ExerciseLayout'
import { Lightbulb, SkipForward } from 'lucide-react'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { useNextKey } from '@/hooks/useNextKey'
import type { ScoredExercise, ScoredRun, ScoredVerdict } from './useScoredRun'

interface ScoredExerciseScreenProps<E extends ScoredExercise, V extends ScoredVerdict> {
  run: ScoredRun<E, V>
  title: string
  back: { to: string; label: string }
  /** The question about the position. */
  prompt: string
  /** The rule or idea, under the title; absent to keep a review from naming it. */
  goal?: string | null
  /** What the coach says before the answer, without and with a hint. */
  coachIdle: string
  coachHinted: string
  /** Facts about the position, such as the development counter. */
  facts?: ReactNode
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
  facts,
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
    <ExerciseLayout
      title={title}
      back={back}
      goal={phase.kind !== 'finished' && goal}
      status={{ text: status, tone, turn: playerColor }}
      remark={phase.kind === 'player' ? (run.hinted ? coachHinted : coachIdle) : run.remark || '…'}
      progress={
        phase.kind !== 'finished' &&
        (progress ?? `Position ${Math.min(run.index + 1, run.total)} of ${run.total}`)
      }
      shortProgress={
        phase.kind !== 'finished' &&
        progress === undefined &&
        `${Math.min(run.index + 1, run.total)}/${run.total}`
      }
      facts={phase.kind !== 'finished' && facts}
      actions={
        <ActionBar
          label="Exercise controls"
          start={
            phase.kind === 'player' && (
              <Button onClick={run.hint} disabled={run.hinted} title="A hint counts the position as a miss">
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
      }
    >
      {phase.kind === 'finished' || !board ? (
        summary
      ) : (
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
              <PromotionPicker color={playerColor} onSelect={run.promote} onCancel={run.cancelPromotion} />
            )
          }
        />
      )}
    </ExerciseLayout>
  )
}
