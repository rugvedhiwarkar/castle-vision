import type { ReactNode } from 'react'
import { ScoredExerciseScreen } from '@/features/exercises/ScoredExerciseScreen'
import type { useExerciseRun } from '../useExerciseRun'
import { DevelopmentCounter } from './DevelopmentCounter'

interface ExerciseScreenProps {
  run: ReturnType<typeof useExerciseRun>
  title: string
  back: { to: string; label: string }
  /** Shown in place of the board once every exercise is answered. */
  summary: ReactNode
}

/** An opening exercise session: the shared screen, with the rule and the development counter. */
export function ExerciseScreen({ run, title, back, summary }: ExerciseScreenProps) {
  return (
    <ScoredExerciseScreen
      run={run}
      title={title}
      back={back}
      prompt={run.prompt}
      goal={run.principle?.rule}
      coachIdle="Many moves are fine here. I want the one that follows the rule."
      coachHinted="I’ve lit up what this rule is about. Now find the move."
      belowBoard={run.board && <DevelopmentCounter fen={run.board.fen} player={run.playerColor} />}
      summary={summary}
    />
  )
}
