import { use, useMemo, useState } from 'react'
import { LayoutGrid, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { FocusBar } from '@/components/ui/FocusBar'
import { useCompactShell } from '@/components/ui/focusBarSlot'
import { useBesideBoard } from '@/components/ui/useBesideBoard'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { StatTile } from '@/components/ui/StatTile'
import { AnalyseButton } from '@/features/analysis/components/AnalyseButton'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { cx } from '@/lib/cx'
import { formatSeconds } from '@/lib/format'
import { PuzzleBoard } from '../components/PuzzleBoard'
import { puzzleAnalysis } from '../puzzle'
import { loadPuzzlePool, type PuzzlePool } from '../puzzlePool'
import { ideaThemes, themeName } from '../themeFilter'
import { ThemeIcon } from '../themeIcons'
import { parseThemeQuery, type ThemeQuery } from '../themeQuery'
import { isProvisional } from '../trainer/glicko'
import { DIFFICULTIES, PLAY_AS } from '../trainer/selection'
import { useTrainer } from '../trainer/useTrainer'
import styles from './TrainerPage.module.css'

const signed = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(Math.round(value))}`

const DIFFICULTY_OPTIONS = DIFFICULTIES.map(({ id, label }) => ({ value: id, label }))
const PLAY_AS_OPTIONS = PLAY_AS.map((value) => ({
  value,
  label: value.charAt(0).toUpperCase() + value.slice(1),
}))

/**
 * Puzzles one after another, rated as on Lichess: the healthy mix at `/puzzles`, or the
 * themes named in the URL. Remounts the session whenever the selection changes.
 */
export function TrainerPage() {
  const pool = use(loadPuzzlePool())
  const [params] = useSearchParams()
  const query = useMemo(() => parseThemeQuery(params), [params])
  const sessionKey = `${query.match}:${query.themes.join('.')}`
  return <TrainerSession key={sessionKey} pool={pool} query={query} />
}

function TrainerSession({ pool, query }: { pool: PuzzlePool; query: ThemeQuery }) {
  const trainer = useTrainer(pool, query)
  /** Hint and Show solution sit in the panel, below the puzzle options. */
  const [assistsSlot, setAssistsSlot] = useState<HTMLDivElement | null>(null)
  const [statusSlot, setStatusSlot] = useState<HTMLDivElement | null>(null)
  const beside = useBesideBoard()
  const compact = useCompactShell()
  const { settings, glicko, puzzle, line, finished, session } = trainer
  const solvedInSession = session.filter((round) => round.solved).length
  const sessionDelta = session.reduce((sum, round) => sum + round.delta, 0)
  const { themes, match } = query
  const themed = themes.length > 0

  const heading = !themed
    ? 'Puzzles'
    : themes.length === 1
      ? themeName(themes[0] ?? '')
      : `${themes.length} themes`

  const options = (
    <section className={styles.options} aria-label="Puzzle options">
      <SegmentedControl
        label="Difficulty"
        value={settings.difficulty}
        options={DIFFICULTY_OPTIONS}
        onChange={(difficulty) => trainer.updateSettings({ difficulty })}
      />
      <SegmentedControl
        label="Play as"
        value={settings.playAs}
        options={PLAY_AS_OPTIONS}
        onChange={(playAs) => trainer.updateSettings({ playAs })}
      />
      {trainer.attempted && !finished && <p className={styles.meta}>Changes apply from the next puzzle.</p>}
    </section>
  )

  if (!puzzle || !line) {
    return (
      <div className={styles.empty}>
        <h1>No puzzles match</h1>
        <p>
          {themed
            ? `No ${settings.playAs === 'random' ? '' : `${settings.playAs} `}puzzle has ${match === 'all' ? 'all of' : 'any of'} the selected themes.`
            : 'No puzzle matches these options.'}
        </p>
        {options}
        <p>
          <Link to="/puzzles/themes">Choose other themes</Link>
          {themed && (
            <>
              {' · '}
              <Link to="/puzzles">Healthy mix</Link>
            </>
          )}
        </p>
      </div>
    )
  }

  return (
    <>
      <FocusBar
        back={{ to: '/train', label: 'Train' }}
        title={heading}
        progress={`${Math.round(glicko.rating)}${isProvisional(glicko) ? '?' : ''}`}
      />
      <BoardLayout
        label="Puzzle"
        order={compact ? ['board', 'right', 'left'] : ['board', 'left', 'right']}
        fill
        left={{
          label: 'Puzzles',
          content: (
            <>
              <header className={styles.header}>
                {!compact && (
                  <h1 className={styles.title}>
                    <span className={styles.titleIcon} aria-hidden="true">
                      <ThemeIcon theme={themes.length === 1 ? (themes[0] ?? '') : null} size={20} />
                    </span>
                    {heading}
                  </h1>
                )}
                {themed && (
                  <ul
                    className={styles.chips}
                    aria-label={match === 'all' ? 'All of these themes' : 'Any of these themes'}
                  >
                    {themes.length > 1 && (
                      <li className={styles.matchNote}>{match === 'all' ? 'all of' : 'any of'}</li>
                    )}
                    {themes.map((theme) => (
                      <li key={theme} className={styles.chip}>
                        {themeName(theme)}
                      </li>
                    ))}
                  </ul>
                )}
                <nav className={styles.headerLinks} aria-label="Puzzle selection">
                  <Link to="/puzzles/themes" className={styles.headerLink}>
                    <LayoutGrid size={14} aria-hidden="true" />
                    {themed ? 'Change themes' : 'Choose themes'}
                  </Link>
                  {themed && (
                    <Link to="/puzzles" className={styles.headerLink}>
                      <X size={14} aria-hidden="true" />
                      Healthy mix
                    </Link>
                  )}
                </nav>
              </header>
              {beside && <div ref={setStatusSlot} />}
              {options}
            </>
          ),
        }}
        right={{
          label: 'Results',
          content: (
            <>
              <dl className={styles.stats}>
                <StatTile
                  label="Rating"
                  value={
                    <>
                      {Math.round(glicko.rating)}
                      {isProvisional(glicko) ? '?' : ''}
                    </>
                  }
                />
                <StatTile
                  label="Session"
                  value={session.length === 0 ? '—' : signed(sessionDelta)}
                  tone={session.length === 0 ? 'neutral' : sessionDelta >= 0 ? 'success' : 'danger'}
                />
              </dl>
              <p className={styles.meta}>
                {solvedInSession}/{session.length} solved this session
              </p>

              {finished && (
                <div className={styles.result} role="status">
                  <p className={finished.solved ? styles.solved : styles.failed}>
                    {finished.solved ? 'Solved' : finished.assisted ? 'Helped' : 'Missed'} in{' '}
                    {formatSeconds(finished.ms)}
                    <span className={styles.delta}>{signed(finished.delta)}</span>
                  </p>
                  <p className={styles.meta}>
                    Puzzle rated {puzzle.rating}
                    {ideaThemes(puzzle.themes).length > 0 && (
                      <> · {ideaThemes(puzzle.themes).slice(0, 4).map(themeName).join(', ')}</>
                    )}
                  </p>
                  {!finished.solved && (
                    <p className={styles.meta}>
                      Saved to <Link to="/puzzles/mistakes">blunder puzzles</Link> to try again later.
                    </p>
                  )}
                  <AnalyseButton block game={puzzleAnalysis(line)} title={`Puzzle ${puzzle.id}`} />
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

              <ActionBar
                label="Puzzle controls"
                start={<div ref={setAssistsSlot} className={styles.assists} />}
              >
                {trainer.awaitingNext && (
                  <Button variant="primary" onClick={trainer.next} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
                    Next puzzle <KeyHint>Enter</KeyHint>
                  </Button>
                )}
              </ActionBar>

              {session.length > 0 && (
                <ol className={styles.history} aria-label="This session">
                  {session.map((round) => (
                    <li
                      key={`${round.puzzleId}-${round.at}`}
                      className={cx(styles.round, round.solved ? styles.win : styles.loss)}
                      title={`${round.solved ? 'Solved' : 'Missed'} · rated ${round.puzzleRating} · ${signed(round.delta)}`}
                    >
                      <span className="visually-hidden">
                        {round.solved ? 'Solved' : 'Missed'} puzzle rated {round.puzzleRating}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </>
          ),
        }}
      >
        <PuzzleBoard
          key={puzzle.id}
          line={line}
          onCorrectMove={trainer.onCorrectMove}
          onFinish={trainer.onFinish}
          assistsTarget={assistsSlot}
          statusTarget={statusSlot}
        />
      </BoardLayout>
    </>
  )
}
