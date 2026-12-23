import { useMemo, useState } from 'react'
import { SkipForward } from 'lucide-react'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { useBesideBoard } from '@/components/ui/useBesideBoard'
import { ExerciseLayout } from '@/features/exercises/ExerciseLayout'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { useNextKey } from '@/hooks/useNextKey'
import { PuzzleBoard } from '@/features/tactics/components/PuzzleBoard'
import { preparePuzzle, type Puzzle } from '@/features/tactics/puzzle'
import type { PuzzleOutcome } from '@/features/tactics/usePuzzleRunner'
import { puzzleRemark } from '../words'

interface PuzzleStepProps {
  puzzle: Puzzle
  title: string
  back: { to: string; label: string }
  progress: string
  nextLabel: string
  onDone: (solved: boolean) => void
}

/** One puzzle of a chapter's practice or a review. Remount (with a `key`) for the next. */
export function PuzzleStep({ puzzle, title, back, progress, nextLabel, onDone }: PuzzleStepProps) {
  const line = useMemo(() => preparePuzzle(puzzle), [puzzle])
  const [assists, setAssists] = useState<HTMLDivElement | null>(null)
  const [status, setStatus] = useState<HTMLDivElement | null>(null)
  const [outcome, setOutcome] = useState<PuzzleOutcome | null>(null)
  const beside = useBesideBoard()
  useNextKey(() => outcome && onDone(outcome.solved), outcome !== null)
  return (
    <ExerciseLayout
      title={title}
      back={back}
      remark={
        outcome
          ? puzzleRemark(outcome.solved, outcome.assisted)
          : 'Scan first: checks, captures, threats. Then play.'
      }
      progress={progress}
      facts={beside && <div ref={setStatus} />}
      actions={
        <ActionBar label="Puzzle controls" start={<div ref={setAssists} style={{ display: 'contents' }} />}>
          {outcome && (
            <Button
              variant="primary"
              onClick={() => onDone(outcome.solved)}
              aria-keyshortcuts={NEXT_KEYSHORTCUTS}
            >
              <SkipForward size={16} aria-hidden="true" />
              {nextLabel}
              <KeyHint>Enter</KeyHint>
            </Button>
          )}
        </ActionBar>
      }
    >
      <PuzzleBoard line={line} statusTarget={status} assistsTarget={assists} onFinish={setOutcome} />
    </ExerciseLayout>
  )
}
