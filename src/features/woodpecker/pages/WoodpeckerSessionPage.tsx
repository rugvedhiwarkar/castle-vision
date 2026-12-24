import { use, useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { FocusBar } from '@/components/ui/FocusBar'
import { useCompactShell } from '@/components/ui/focusBarSlot'
import { useBesideBoard } from '@/components/ui/useBesideBoard'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { KeyHint } from '@/components/ui/KeyHint'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { StatTile } from '@/components/ui/StatTile'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { useWallClock } from '@/hooks/useWallClock'
import { formatDuration, formatSeconds } from '@/lib/format'
import { AnalyseButton } from '@/features/analysis/components/AnalyseButton'
import { PuzzleBoard } from '@/features/tactics/components/PuzzleBoard'
import { puzzleAnalysis } from '@/features/tactics/puzzle'
import { usePuzzleLookup, type PuzzleLookup } from '@/features/tactics/puzzleLookup'
import { loadPuzzlePool } from '@/features/tactics/puzzlePool'
import { ideaThemes, themeName } from '@/features/tactics/themeFilter'
import { formatDate } from '@/lib/format'
import { CycleComplete } from '../components/CycleComplete'
import { CycleHistory } from '../components/CycleHistory'
import { WeekStrip } from '../components/WeekStrip'
import { remainingInCycle, type WoodpeckerSet } from '../model'
import { describeDays, projectedFinish, streak, todayProgress } from '../schedule'
import { useWoodpeckerSession } from '../useWoodpeckerSession'
import { useWoodpeckerSets } from '../useWoodpeckerSets'
import styles from './WoodpeckerSessionPage.module.css'
import { WOODPECKER_PATH } from '../paths'

export function WoodpeckerSessionPage() {
  const { setId } = useParams()
  const pool = use(loadPuzzlePool())
  const lookup = usePuzzleLookup(pool)
  const { sets, update } = useWoodpeckerSets()
  const set = sets.find((candidate) => candidate.id === setId)

  const updateSet = useCallback(
    (transform: (set: WoodpeckerSet) => WoodpeckerSet) => {
      if (setId) update(setId, transform)
    },
    [setId, update],
  )

  if (!set) {
    return (
      <div className={styles.missing}>
        <h1>Set not found</h1>
        <p>It may have been deleted.</p>
        <Link to={WOODPECKER_PATH}>Back to your sets</Link>
      </div>
    )
  }

  if (!lookup) return <p className={styles.loading}>Loading your puzzles…</p>
  return <WoodpeckerSession key={set.id} set={set} lookup={lookup} updateSet={updateSet} />
}

interface WoodpeckerSessionProps {
  set: WoodpeckerSet
  lookup: PuzzleLookup
  updateSet: (transform: (set: WoodpeckerSet) => WoodpeckerSet) => void
}

function WoodpeckerSession({ set, lookup, updateSet }: WoodpeckerSessionProps) {
  const session = useWoodpeckerSession(set, lookup, updateSet)
  const [assistsSlot, setAssistsSlot] = useState<HTMLDivElement | null>(null)
  const [statusSlot, setStatusSlot] = useState<HTMLDivElement | null>(null)
  const beside = useBesideBoard()
  const compact = useCompactShell()
  const { line, puzzle, outcome, stats, targetMs, cycleIndex } = session
  const total = set.puzzleIds.length
  const now = useWallClock()
  const today = set.schedule ? todayProgress(set, set.schedule, now) : null
  const currentStreak = set.schedule ? streak(set, set.schedule, now) : 0
  const finish = set.schedule
    ? projectedFinish(remainingInCycle(set), set.schedule, now, today?.done ?? 0)
    : null

  return (
    <>
      <FocusBar
        back={{ to: WOODPECKER_PATH, label: 'Woodpecker' }}
        title={set.name}
        progress={session.position !== null && `${session.position}/${total}`}
      />
      <BoardLayout
        label="Puzzle"
        order={['board', 'left', 'right']}
        fill
        left={{
          label: 'Session',
          content: (
            <>
              {!compact && (
                <header className={styles.header}>
                  <Link to={WOODPECKER_PATH} className={styles.back}>
                    ← All sets
                  </Link>
                  <h1 className={styles.title}>{set.name}</h1>
                </header>
              )}
              {beside && <div ref={setStatusSlot} />}

              <dl className={styles.stats}>
                <StatTile
                  label="Puzzle"
                  value={session.position === null ? '—' : `${session.position}/${total}`}
                />
                <StatTile label="Cycle" value={`${cycleIndex + 1}/${set.targetCycles}`} />
                <StatTile label="Time" value={formatDuration(session.elapsedMs)} />
                <StatTile label="Target" value={targetMs === null ? '—' : formatDuration(targetMs)} />
              </dl>
              <ProgressBar value={stats.progress} label={`Cycle ${cycleIndex + 1} progress`} />

              {set.schedule && today && (
                <div className={styles.today}>
                  <div>
                    <p className={styles.todayCount}>
                      Today {Math.min(today.done, today.goal)}/{today.goal}
                      {!today.trainingDay && <span className={styles.meta}> · rest day</span>}
                    </p>
                    <p className={styles.meta}>
                      {describeDays(set.schedule.days)}
                      {currentStreak > 0 && ` · ${currentStreak}-day streak`}
                    </p>
                  </div>
                  <WeekStrip set={set} schedule={set.schedule} now={now} />
                </div>
              )}
            </>
          ),
        }}
        right={{
          label: 'Results',
          content: (
            <>
              {outcome && puzzle && (
                <div className={styles.result}>
                  <p className={outcome.solved ? styles.solved : styles.failed}>
                    {outcome.solved ? 'Solved' : 'Missed'} in {formatSeconds(outcome.ms)}
                  </p>
                  <p className={styles.meta}>
                    Rated {puzzle.rating}
                    {ideaThemes(puzzle.themes).length > 0 && (
                      <> · {ideaThemes(puzzle.themes).slice(0, 3).map(themeName).join(', ')}</>
                    )}
                  </p>
                  {line && <AnalyseButton block game={puzzleAnalysis(line)} title={`Puzzle ${puzzle.id}`} />}
                  <a
                    className={styles.meta}
                    href={`https://lichess.org/training/${puzzle.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    This puzzle on Lichess ↗
                  </a>
                </div>
              )}

              <p className={styles.accuracy}>
                {stats.attempted === 0
                  ? 'Solve each puzzle once; the clock only runs while a puzzle is on the board.'
                  : `This cycle: ${stats.solved}/${stats.attempted} solved (${stats.accuracy ?? 0}%)`}
              </p>

              <CycleHistory set={set} />

              {session.paused && today ? (
                <ActionBar
                  label="Today’s goal"
                  start={<ButtonLink to={WOODPECKER_PATH}>Done for today</ButtonLink>}
                >
                  <Button variant="primary" onClick={session.continuePastGoal}>
                    Keep going
                  </Button>
                </ActionBar>
              ) : (
                <ActionBar
                  label="Puzzle controls"
                  start={<div ref={setAssistsSlot} className={styles.assists} />}
                >
                  {session.awaitingNext && (
                    <Button variant="primary" onClick={session.advance} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
                      Next puzzle <KeyHint>Enter</KeyHint>
                    </Button>
                  )}
                </ActionBar>
              )}
            </>
          ),
        }}
      >
        {session.paused && today ? (
          <div className={styles.goal}>
            <p className={styles.goalTitle}>Today&rsquo;s goal complete</p>
            <p className={styles.meta}>
              {today.done} {today.done === 1 ? 'puzzle' : 'puzzles'} solved today
              {currentStreak > 1 && ` · ${currentStreak}-day streak`}
              {finish !== null && ` · on pace to finish this cycle around ${formatDate(finish)}`}
            </p>
          </div>
        ) : line ? (
          <PuzzleBoard
            key={`${cycleIndex}:${line.id}`}
            line={line}
            onStart={session.onStart}
            onFinish={session.onFinish}
            assistsTarget={assistsSlot}
            statusTarget={statusSlot}
          />
        ) : (
          <CycleComplete set={set} onStartNext={session.beginNextCycle} />
        )}
      </BoardLayout>
    </>
  )
}
