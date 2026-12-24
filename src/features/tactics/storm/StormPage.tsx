import { use, useState } from 'react'
import { Flag, Play, RotateCcw, TriangleAlert, Zap } from 'lucide-react'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { StatTile } from '@/components/ui/StatTile'
import { FocusBar } from '@/components/ui/FocusBar'
import { useBesideBoard } from '@/components/ui/useBesideBoard'
import { AnalysisDialog } from '@/features/analysis/components/AnalysisDialog'
import { useHotkeys } from '@/hooks/useHotkeys'
import { cx } from '@/lib/cx'
import { formatSeconds } from '@/lib/format'
import { PuzzleBoard } from '../components/PuzzleBoard'
import { preparePuzzle, puzzleAnalysis, type Puzzle } from '../puzzle'
import { loadPuzzlePool, type PuzzlePool } from '../puzzlePool'
import { MISTAKE_PENALTY_MS, nextComboMilestone, STORM_DURATION_MS, type StormResult } from './model'
import { useStorm, type FinishedStorm } from './useStorm'
import styles from './StormPage.module.css'

/** How long a +3s / −10s note stays beside the clock. */
const CLOCK_CHANGE_VISIBLE_MS = 1200

const formatClock = (ms: number): string => {
  const seconds = Math.ceil(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** Puzzle Storm, after Lichess: as many puzzles as you can in three minutes. */
export function StormPage() {
  const pool = use(loadPuzzlePool())
  const [attempt, setAttempt] = useState(0)
  return (
    <StormSession
      key={attempt}
      pool={pool}
      launched={attempt > 0}
      onRestart={() => setAttempt((n) => n + 1)}
    />
  )
}

interface StormSessionProps {
  pool: PuzzlePool
  /** Whether the board is shown straight away (any run after the first). */
  launched: boolean
  onRestart: () => void
}

function StormSession({ pool, launched: initiallyLaunched, onRestart }: StormSessionProps) {
  const storm = useStorm(pool)
  const { state, line, remaining, now, records, finished } = storm
  const [launched, setLaunched] = useState(initiallyLaunched)
  const [statusSlot, setStatusSlot] = useState<HTMLDivElement | null>(null)
  const beside = useBesideBoard()
  const score = state.results.filter((result) => result.solved).length

  useHotkeys(
    (event) => {
      if (event.key !== 'Enter' || event.target instanceof HTMLButtonElement) return
      event.preventDefault()
      if (!launched) setLaunched(true)
      else onRestart()
    },
    !launched || state.phase === 'over',
  )

  if (!launched) {
    return (
      <div className={styles.intro}>
        <span className={styles.introIcon} aria-hidden="true">
          <Zap size={30} />
        </span>
        <h1 className={styles.title}>Puzzle Storm</h1>
        <p className={styles.lead}>
          Solve as many puzzles as you can in {STORM_DURATION_MS / 60_000} minutes. They start easy and get
          harder as you go.
        </p>
        <ul className={styles.rules}>
          <li>The clock starts with the first puzzle.</li>
          <li>A wrong move costs {MISTAKE_PENALTY_MS / 1000} seconds and your combo.</li>
          <li>Correct moves in a row build a combo that wins back time.</li>
        </ul>
        <dl className={styles.records}>
          <StatTile label="Today" value={records.today ?? '—'} />
          <StatTile label="Best" value={records.allTime ?? '—'} />
          <StatTile label="Runs" value={records.runs} />
        </dl>
        <Button variant="primary" onClick={() => setLaunched(true)}>
          <Play size={16} aria-hidden="true" />
          Start <kbd className={styles.kbd}>Enter</kbd>
        </Button>
      </div>
    )
  }

  if (state.phase === 'over' && finished) {
    return <StormSummaryView pool={pool} finished={finished} results={state.results} onRestart={onRestart} />
  }

  const milestone = nextComboMilestone(state.combo)
  const comboProgress = (state.combo - milestone.from) / (milestone.at - milestone.from)
  const change =
    state.clockChange && now - state.clockChange.at < CLOCK_CHANGE_VISIBLE_MS ? state.clockChange : null
  const current = state.run[state.index]

  return (
    <>
      <FocusBar back={{ to: '/train', label: 'Train' }} title="Puzzle Storm" />
      <BoardLayout
        label="Puzzle"
        order={['left', 'board', 'right']}
        fill
        left={{
          label: 'Clock and score',
          content: (
            <>
              <div
                className={cx(
                  styles.clock,
                  remaining <= 20_000 && state.phase === 'playing' && styles.clockLow,
                )}
              >
                <span
                  className={styles.clockValue}
                  role="timer"
                  aria-label={`${Math.ceil(remaining / 1000)} seconds left`}
                >
                  {formatClock(remaining)}
                </span>
                {change && (
                  <span
                    key={change.at}
                    className={cx(styles.clockChange, change.ms > 0 ? styles.gain : styles.loss)}
                    aria-live="polite"
                  >
                    {change.ms > 0 ? '+' : '−'}
                    {Math.abs(change.ms / 1000)}s
                  </span>
                )}
              </div>

              <div className={styles.score}>
                <span className={styles.scoreValue} aria-live="polite">
                  {score}
                </span>
                <span className={styles.scoreLabel}>puzzles solved</span>
              </div>

              {beside && <div ref={setStatusSlot} />}
            </>
          ),
        }}
        right={{
          label: 'Combo',
          content: (
            <>
              <div className={styles.combo}>
                <div className={styles.comboHead}>
                  <span>
                    combo <strong className={styles.comboValue}>{state.combo}</strong>
                  </span>
                  <span className={styles.comboNext}>
                    +{milestone.seconds}s at {milestone.at}
                  </span>
                </div>
                <div
                  className={styles.comboTrack}
                  role="progressbar"
                  aria-label="Progress to the next time bonus"
                  aria-valuemin={milestone.from}
                  aria-valuemax={milestone.at}
                  aria-valuenow={state.combo}
                >
                  <div className={styles.comboFill} style={{ width: `${comboProgress * 100}%` }} />
                </div>
              </div>

              <ResultStrip results={state.results} />

              <ActionBar label="Storm controls">
                <Button onClick={storm.end} disabled={state.phase !== 'playing'}>
                  <Flag size={16} aria-hidden="true" />
                  End run
                </Button>
              </ActionBar>
            </>
          ),
        }}
      >
        {line && current ? (
          <PuzzleBoard
            key={`${state.index}-${current.id}`}
            line={line}
            onStart={storm.onStart}
            onCorrectMove={storm.onCorrectMove}
            onFinish={storm.onFinish}
            setupDelayMs={state.index === 0 ? 400 : 120}
            replyDelayMs={180}
            revealSolution={false}
            assists={false}
            statusTarget={statusSlot}
          />
        ) : (
          <p>Out of puzzles.</p>
        )}
      </BoardLayout>
    </>
  )
}

interface ResultStripProps {
  results: readonly StormResult[]
  /** Makes each result a button that opens it, e.g. for analysis. */
  onSelect?: (puzzleId: string) => void
}

function ResultStrip({ results, onSelect }: ResultStripProps) {
  if (results.length === 0) return null
  return (
    <ol className={styles.results} aria-label="Puzzles this run">
      {results.map((result) => {
        const label = `${result.solved ? 'Solved' : 'Missed'} puzzle rated ${result.rating} in ${formatSeconds(result.ms)}`
        const className = cx(styles.result, result.solved ? styles.win : styles.miss)
        return (
          <li key={result.puzzleId}>
            {onSelect ? (
              <button
                type="button"
                className={className}
                title={`${label} · analyse with Stockfish`}
                onClick={() => onSelect(result.puzzleId)}
              >
                {result.rating}
              </button>
            ) : (
              <span className={className} title={label}>
                <span className="visually-hidden">{label}</span>
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function StormSummaryView({
  pool,
  finished: { summary, previous },
  results,
  onRestart,
}: {
  pool: PuzzlePool
  finished: FinishedStorm
  results: readonly StormResult[]
  onRestart: () => void
}) {
  const [analysing, setAnalysing] = useState<Puzzle | null>(null)
  const allTimeRecord = summary.score > 0 && summary.score > (previous.allTime ?? 0)
  const dailyRecord = !allTimeRecord && summary.score > 0 && summary.score > (previous.today ?? 0)
  const missed = results.filter((result) => !result.solved).length

  return (
    <div className={styles.summary}>
      <header className={styles.summaryHeader}>
        {(allTimeRecord || dailyRecord) && (
          <p className={styles.record}>{allTimeRecord ? 'New all-time record!' : 'New daily record!'}</p>
        )}
        <p className={styles.summaryScore}>{summary.score}</p>
        <p className={styles.scoreLabel}>puzzles solved</p>
      </header>

      <dl className={styles.summaryStats}>
        <StatTile label="Moves" value={summary.moves} />
        <StatTile label="Accuracy" value={`${Math.round(summary.accuracy * 100)}%`} />
        <StatTile label="Best combo" value={summary.bestCombo} />
        <StatTile label="Time" value={formatClock(summary.durationMs)} />
        <StatTile
          label="Per puzzle"
          value={summary.averageMs === null ? '—' : formatSeconds(summary.averageMs)}
        />
        <StatTile label="Highest" value={summary.highest ?? '—'} />
      </dl>

      <div className={styles.review}>
        <ResultStrip results={results} onSelect={(id) => setAnalysing(pool.byId.get(id) ?? null)} />
        <p className={styles.reviewHint}>Pick a puzzle to analyse it with Stockfish.</p>
      </div>
      {analysing && (
        <AnalysisDialog
          game={puzzleAnalysis(preparePuzzle(analysing))}
          title={`Puzzle ${analysing.id}, rated ${analysing.rating}`}
          onClose={() => setAnalysing(null)}
        />
      )}

      <div className={styles.summaryActions}>
        <Button variant="primary" onClick={onRestart}>
          <RotateCcw size={16} aria-hidden="true" />
          Play again <kbd className={styles.kbd}>Enter</kbd>
        </Button>
        {missed > 0 && (
          <ButtonLink to="/puzzles/mistakes">
            <TriangleAlert size={16} aria-hidden="true" />
            Review {missed} missed
          </ButtonLink>
        )}
      </div>
    </div>
  )
}
