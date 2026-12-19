import { Suspense, use, useMemo, useState } from 'react'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { useNextKey } from '@/hooks/useNextKey'
import { bandRatingText, levelBand, type Level } from '@/features/profiles/level'
import { PuzzleBoard } from '@/features/tactics/components/PuzzleBoard'
import { preparePuzzle, type Puzzle } from '@/features/tactics/puzzle'
import { loadPuzzlePool, type PuzzlePool } from '@/features/tactics/puzzlePool'
import type { PuzzleOutcome } from '@/features/tactics/usePuzzleRunner'
import { defaultRng } from '@/lib/random'
import {
  answerPlacement,
  isPlacementDone,
  isPlacementPuzzle,
  nextPlacementPuzzle,
  PLACEMENT_PUZZLES,
  placementLevel,
  startPlacement,
  type PlacementState,
} from '../placement'
import styles from './Placement.module.css'

interface PlacementProps {
  /** Where the estimate starts: the band the player picked, if any. */
  start?: number
  onDone: (level: Level) => void
  onCancel: () => void
}

/** "Find my level": six puzzles, then a level to keep or leave. */
export function Placement(props: PlacementProps) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading puzzles…</p>}>
      <PlacementRun {...props} poolPromise={loadPuzzlePool()} />
    </Suspense>
  )
}

function PlacementRun({
  poolPromise,
  start,
  onDone,
  onCancel,
}: PlacementProps & { poolPromise: Promise<PuzzlePool> }) {
  const pool = use(poolPromise)
  const candidates = useMemo(() => pool.puzzles.filter(isPlacementPuzzle), [pool])
  const [state, setState] = useState<PlacementState>(() => startPlacement(start))
  const [puzzle, setPuzzle] = useState<Puzzle | null>(() =>
    nextPlacementPuzzle(candidates, state, defaultRng),
  )
  const [outcome, setOutcome] = useState<PuzzleOutcome | null>(null)
  const line = useMemo(() => puzzle && preparePuzzle(puzzle), [puzzle])

  const next = () => {
    if (!puzzle || !outcome) return
    const answered = answerPlacement(state, puzzle, outcome.solved)
    setState(answered)
    setOutcome(null)
    setPuzzle(nextPlacementPuzzle(candidates, answered, defaultRng))
  }
  useNextKey(next, outcome !== null)

  if (isPlacementDone(state) || !puzzle || !line) {
    const level = placementLevel(state)
    const band = levelBand(level.band)
    const BandIcon = band.icon
    const solved = state.answers.filter((answer) => answer.solved).length
    return (
      <div className={styles.result} role="status">
        <p className={styles.note}>
          You solved {solved} of {state.answers.length}.
        </p>
        <p className={styles.level}>
          <BandIcon size={28} aria-hidden="true" className={styles.icon} />
          {band.label}, about {level.rating}
        </p>
        <p className={styles.note}>
          {band.description}, {bandRatingText(band)}. Your puzzle rating keeps adjusting as you train.
        </p>
        <ActionBar label="Your level" start={<Button onClick={onCancel}>Choose myself</Button>}>
          <Button variant="primary" onClick={() => onDone(level)}>
            Use this level
          </Button>
        </ActionBar>
      </div>
    )
  }

  return (
    <div className={styles.run}>
      <p className={styles.count}>
        Puzzle {state.answers.length + 1} of {PLACEMENT_PUZZLES}
      </p>
      <div className={styles.board}>
        <PuzzleBoard
          key={puzzle.id}
          line={line}
          assists={false}
          revealSolution={false}
          onFinish={setOutcome}
        />
      </div>
      <ActionBar label="Placement controls" start={<Button onClick={onCancel}>Stop</Button>}>
        {outcome && (
          <Button variant="primary" onClick={next} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
            {state.answers.length + 1 === PLACEMENT_PUZZLES ? 'See my level' : 'Next puzzle'}
            <KeyHint>Enter</KeyHint>
          </Button>
        )}
      </ActionBar>
    </div>
  )
}
