import { use, useState } from 'react'
import { CalendarDays, Check, Share2 } from 'lucide-react'
import { Link } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { StatTile } from '@/components/ui/StatTile'
import { FocusBar } from '@/components/ui/FocusBar'
import { useCompactShell } from '@/components/ui/focusBarSlot'
import { useBesideBoard } from '@/components/ui/useBesideBoard'
import { AnalyseButton } from '@/features/analysis/components/AnalyseButton'
import { useAccount } from '@/features/community/accountStore'
import { ACCOUNT_PATH } from '@/features/community/paths'
import { onboardingStore } from '@/features/onboarding/persistence'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { usePersistentState } from '@/hooks/usePersistentState'
import { cx } from '@/lib/cx'
import { formatWait } from '@/lib/format'
import { PuzzleBoard } from '../components/PuzzleBoard'
import { positionAtPly, puzzleAnalysis, type PuzzleLine } from '../puzzle'
import { ideaThemes, themeName } from '../themeFilter'
import { isPerfect, isSolved, shareText, type DailyMark, type DailyResult } from './model'
import { loadDailyPuzzles } from './puzzles'
import { puzzleNumber } from './schedule'
import { useDailyPuzzle } from './useDailyPuzzle'
import { useShare } from './useShare'
import styles from './DailyPage.module.css'

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

/** One puzzle a day, the same for everyone, open to anyone with the link. */
export function DailyPage() {
  const daily = useDailyPuzzle(use(loadDailyPuzzles()))
  const { day, puzzle, line, result, streak, nextIn } = daily
  /** The day whose puzzle was already finished when it was opened: its last position is shown, not the puzzle again. */
  const [doneOnOpening, setDoneOnOpening] = useState(result ? day : null)
  const [assistsSlot, setAssistsSlot] = useState<HTMLDivElement | null>(null)
  const [statusSlot, setStatusSlot] = useState<HTMLDivElement | null>(null)
  const beside = useBesideBoard()
  const compact = useCompactShell()
  const { share, copied } = useShare()
  const [{ status }] = usePersistentState(onboardingStore)

  return (
    <>
      <FocusBar
        back={{ to: '/train', label: 'Train' }}
        title="Daily Puzzle"
        progress={`#${puzzleNumber(day)}`}
      />
      <BoardLayout
        label="Daily Puzzle"
        order={compact ? ['board', 'right', 'left'] : ['board', 'left', 'right']}
        fill
        left={{
          label: 'Daily Puzzle',
          content: (
            <>
              <header className={styles.header}>
                {!compact && (
                  <h1 className={styles.title}>
                    <span className={styles.icon} aria-hidden="true">
                      <CalendarDays size={20} />
                    </span>
                    Daily Puzzle
                  </h1>
                )}
                <p className={styles.meta}>
                  #{puzzleNumber(day)} · {dateFormat.format(Date.parse(day))}
                </p>
              </header>
              {beside && <div ref={setStatusSlot} />}
              <p className={styles.meta}>
                Everyone gets the same puzzle: easiest on Monday, hardest on Sunday. After a wrong move, try
                again.
              </p>
            </>
          ),
        }}
        right={{
          label: 'Result',
          content: (
            <>
              <dl className={styles.stats}>
                <StatTile label="Streak" value={streak} />
                <StatTile label="Solved" value={daily.solvedDays} />
              </dl>
              {result && (
                <div className={styles.result} role="status">
                  <p className={styles.verdict}>{verdictOf(result)}</p>
                  <Squares marks={result.marks} />
                  <p className={styles.meta}>
                    Puzzle rated {puzzle.rating}
                    {ideaThemes(puzzle.themes).length > 0 && (
                      <> · {ideaThemes(puzzle.themes).slice(0, 3).map(themeName).join(', ')}</>
                    )}
                  </p>
                  <AnalyseButton
                    block
                    game={puzzleAnalysis(line)}
                    title={`Daily Puzzle #${puzzleNumber(day)}`}
                  />
                  {nextIn !== null && <p className={styles.meta}>Next puzzle {formatWait(nextIn)}</p>}
                  <KeepStreak />
                </div>
              )}
              <ActionBar
                label="Puzzle controls"
                start={
                  result ? (
                    // Someone who came by a shared link has yet to be welcomed.
                    <ButtonLink to={status === 'pending' ? '/' : '/puzzles'}>
                      {status === 'pending' ? 'Start training' : 'More puzzles'}
                    </ButtonLink>
                  ) : (
                    <div ref={setAssistsSlot} className={styles.assists} />
                  )
                }
              >
                {nextIn === null ? (
                  <Button
                    variant="primary"
                    onClick={() => {
                      setDoneOnOpening(null)
                      daily.toToday()
                    }}
                  >
                    Today’s puzzle
                  </Button>
                ) : (
                  result && (
                    <Button
                      variant="primary"
                      onClick={() =>
                        void share(
                          shareText({ day, marks: result.marks, streak, origin: window.location.origin }),
                        )
                      }
                    >
                      {copied ? (
                        <Check size={16} aria-hidden="true" />
                      ) : (
                        <Share2 size={16} aria-hidden="true" />
                      )}
                      <span aria-live="polite">
                        {copied === null ? 'Share' : copied ? 'Copied' : 'Could not copy'}
                      </span>
                    </Button>
                  )
                )}
              </ActionBar>
            </>
          ),
        }}
      >
        {doneOnOpening === day ? (
          <FinishedBoard line={line} />
        ) : (
          <PuzzleBoard
            key={day}
            line={line}
            retry
            onFinish={daily.onFinish}
            assistsTarget={assistsSlot}
            statusTarget={statusSlot}
          />
        )}
      </BoardLayout>
    </>
  )
}

const verdictOf = (result: DailyResult): string =>
  isPerfect(result) ? 'Solved, every move at the first try' : isSolved(result) ? 'Solved' : 'Solution shown'

const MARK_LABELS: Readonly<Record<DailyMark, string>> = {
  first: 'found at the first try',
  helped: 'found with a hint or another try',
  shown: 'shown',
}

/** One square a move, as they are shared. */
function Squares({ marks }: { marks: readonly DailyMark[] }) {
  const moves = marks.map((mark, index) => ({ mark, label: `Move ${index + 1}: ${MARK_LABELS[mark]}` }))
  return (
    <ol className={styles.squares} aria-label="Your moves">
      {moves.map(({ mark, label }) => (
        <li key={label} className={cx(styles.square, styles[mark])} title={label}>
          <span className="visually-hidden">{label}</span>
        </li>
      ))}
    </ol>
  )
}

function KeepStreak() {
  const account = useAccount(activeProfile(useProfiles()).id)
  if (account.phase !== 'signed-out' || account.providers.length === 0) return null
  return (
    <p className={styles.meta}>
      <Link to={ACCOUNT_PATH}>Sign in</Link> to keep your streak on every device.
    </p>
  )
}

/** The puzzle as it ended, for a player who comes back the same day. */
function FinishedBoard({ line }: { line: PuzzleLine }) {
  const last = line.solution.at(-1) ?? line.setupMove
  return (
    <Chessboard
      resizable
      fen={positionAtPly(line, line.solution.length)}
      orientation={line.player}
      lastMove={[last.from, last.to]}
      label="Today’s puzzle, solved"
    />
  )
}
