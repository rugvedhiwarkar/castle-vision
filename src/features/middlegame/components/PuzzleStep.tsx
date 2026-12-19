import { useMemo, useState } from 'react'
import { ArrowLeft, SkipForward } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import { COACH } from '@/features/coach/persona'
import styles from '@/features/endgames/pages/PlayoutPage.module.css'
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
  const [outcome, setOutcome] = useState<PuzzleOutcome | null>(null)
  return (
    <div className={styles.layout}>
      <div className={styles.stage}>
        <PuzzleBoard line={line} assistsTarget={assists} onFinish={setOutcome} />
      </div>
      <aside className={styles.panel}>
        <header className={styles.header}>
          <Link to={back.to} className={styles.back}>
            <ArrowLeft size={16} aria-hidden="true" />
            {back.label}
          </Link>
          <h1 className={styles.title}>{title}</h1>
        </header>
        <section className={styles.coach} aria-labelledby="puzzle-coach">
          <div className={styles.coachHeader}>
            <CoachPortrait speaking={false} className={styles.portrait} />
            <h2 id="puzzle-coach" className={styles.coachName}>
              {COACH.name}
            </h2>
          </div>
          <p className={styles.remark} aria-live="polite">
            {outcome
              ? puzzleRemark(outcome.solved, outcome.assisted)
              : 'Scan first: checks, captures, threats. Then play.'}
          </p>
        </section>
        <p className={styles.progress}>{progress}</p>
        <div ref={setAssists} />
        {outcome && (
          <div className={styles.actions}>
            <Button variant="primary" onClick={() => onDone(outcome.solved)}>
              <SkipForward size={16} aria-hidden="true" />
              {nextLabel}
            </Button>
          </div>
        )}
      </aside>
    </div>
  )
}
