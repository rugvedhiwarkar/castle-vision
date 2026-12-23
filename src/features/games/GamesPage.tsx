import { useEffect, useMemo, useState } from 'react'
import { CheckSquare, Cpu, Pause, RefreshCw, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { gameHistoryStore } from '@/features/play/persistence'
import { setsStore } from '@/features/woodpecker/persistence'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useTransient } from '@/hooks/useTransient'
import { cx } from '@/lib/cx'
import { formatDate } from '@/lib/format'
import type { AnalyserStatus } from './analyser'
import { useAnalyserStatus } from './backgroundAnalysis'
import { AnalysisChoice, ImportPanel, ImportResult, PgnPanel } from './components/ImportPanel'
import { gameFromMaia } from './maiaImport'
import { SPEEDS, type Speed } from './importOptions'
import { GAME_LABELS, GAME_SOURCES, playerScore, type Game, type GameSource } from './model'
import { analysisProgress, summaryOf } from './review'
import { gamePath } from './paths'
import { ALL_GAMES, filterGames, toggleAll, toggleSelected, type GameFilter } from './selection'
import {
  deletedGamesStore,
  deleteGames,
  gamesSettingsStore,
  holdAnalysis,
  importGames,
  needsReanalysis,
  queueAnalysis,
  reanalyse,
  useGames,
} from './store'
import { useGameImport } from './useGameImport'
import styles from './GamesPage.module.css'

const RESULT = { 1: 'Win', 0.5: 'Draw', 0: 'Loss' } as const

const SPEED_FILTERS: readonly { value: GameFilter['speed']; label: string }[] = [
  { value: 'all', label: 'All' },
  ...SPEEDS.map((value: Speed) => ({ value, label: GAME_LABELS[value] })),
]

const RESULT_FILTERS: readonly { value: GameFilter['result']; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'win', label: 'Wins' },
  { value: 'draw', label: 'Draws' },
  { value: 'loss', label: 'Losses' },
]

const SOURCE_LABELS: Readonly<Record<GameSource, string>> = {
  chesscom: 'Chess.com',
  lichess: 'Lichess',
  pgn: 'PGN',
  maia: 'Play',
}

/** How long "Delete" waits for its confirming second press. */
const CONFIRM_MS = 4000

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

function analyserText(status: AnalyserStatus, waiting: number, held: number): string {
  switch (status.phase) {
    case 'error':
      return `Analysis stopped: ${status.message}`
    case 'paused':
      if (waiting === 0)
        return held > 0 ? 'Stockfish is resting: no game is waiting for analysis.' : 'Every game is analysed.'
      return `Analysis paused: it runs only while you use the app, and not while the analysis board is open. ${plural(waiting, 'game')} waiting.`
    case 'running':
      return status.task === 'puzzles' && waiting === 0
        ? 'Stockfish is turning your mistakes into puzzles…'
        : `Stockfish is analysing your games: ${plural(waiting, 'game')} to go.`
    case 'idle':
      if (waiting > 0) return `${plural(waiting, 'game')} waiting for analysis.`
      return held > 0 ? 'Stockfish is resting: no game is waiting for analysis.' : 'Every game is analysed.'
  }
}

/** Imported games with their analysis, plus the controls to import more. */
export function GamesPage() {
  const { status, records } = useGames()
  const analyser = useAnalyserStatus()
  const gameImport = useGameImport()
  const [maiaGames] = usePersistentState(gameHistoryStore)
  const [deleted] = usePersistentState(deletedGamesStore)

  // Finished games against Maia join automatically, unless the owner deleted them.
  useEffect(() => {
    const skip = new Set(deleted)
    const finished = maiaGames
      .flatMap((game) => gameFromMaia(game) ?? [])
      .filter((game) => !skip.has(game.id))
    // They follow the import setting, which defaults to analysing later.
    if (finished.length > 0) void importGames(finished, Date.now(), gamesSettingsStore.get().analyseNow)
  }, [maiaGames, deleted])

  const [filter, setFilter] = useState<GameFilter>(ALL_GAMES)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [confirming, setConfirming, cancelConfirm] = useTransient<true>(CONFIRM_MS)
  const [sets] = usePersistentState(setsStore)
  const woodpeckerPuzzles = useMemo(() => new Set(sets.flatMap((set) => set.puzzleIds)), [sets])

  const waiting = records.filter((game) => game.analysisWanted && game.analysis?.completedAt == null)
  const queued = waiting.length
  const notQueued = records.filter((game) => !game.analysisWanted)
  const outdated = records.filter((game) => game.analysis?.completedAt != null && needsReanalysis(game))
  const speeds = SPEED_FILTERS.filter(
    (option) => option.value === 'all' || records.some((game) => game.timeClass === option.value),
  )
  const sources = [
    { value: 'all' as const, label: 'All' },
    ...GAME_SOURCES.filter((source) => records.some((game) => game.source === source)).map((value) => ({
      value,
      label: SOURCE_LABELS[value],
    })),
  ]
  const shown = filterGames(records, filter)
  const shownIds = shown.map((game) => game.id)
  // Only games still in the list count, so a deleted game never lingers in the selection.
  const chosen = records.filter((game) => selected.has(game.id)).map((game) => game.id)
  const allShownSelected = shownIds.length > 0 && shownIds.every((id) => selected.has(id))

  // The list shows an import that went well; only news it can't show is worth a message.
  const { feedback } = gameImport
  const news = feedback && (feedback.tone !== 'success' || feedback.details?.length) ? feedback : null

  const stopSelecting = () => {
    setSelecting(false)
    setSelected(new Set())
    cancelConfirm()
  }

  const remove = () => {
    if (!confirming) {
      setConfirming(true)
      return
    }
    cancelConfirm()
    void deleteGames(chosen, woodpeckerPuzzles).then(() => setSelected(new Set()))
  }

  return (
    <div className={styles.page}>
      <section className={styles.list} aria-label="Games">
        <h1 className={styles.title}>Your Games</h1>
        {news && <ImportResult feedback={news} />}
        {records.length > 0 && (
          <div className={styles.filters}>
            {speeds.length > 2 && (
              <SegmentedControl
                label="Speed"
                value={filter.speed}
                options={speeds}
                onChange={(speed) => setFilter((current) => ({ ...current, speed }))}
              />
            )}
            <SegmentedControl
              label="Result"
              value={filter.result}
              options={RESULT_FILTERS}
              onChange={(result) => setFilter((current) => ({ ...current, result }))}
            />
            {sources.length > 2 && (
              <SegmentedControl
                label="From"
                value={filter.source}
                options={sources}
                onChange={(source) => setFilter((current) => ({ ...current, source }))}
              />
            )}
          </div>
        )}
        {records.length > 0 &&
          (selecting ? (
            <div className={styles.selectionBar} role="toolbar" aria-label="Selected games">
              <span className={styles.selectionCount}>{plural(chosen.length, 'game')} selected</span>
              <Button onClick={() => setSelected((current) => toggleAll(current, shownIds))}>
                {allShownSelected ? 'Clear shown' : `Select all ${shown.length} shown`}
              </Button>
              <Button
                className={confirming ? styles.danger : undefined}
                disabled={chosen.length === 0}
                onClick={remove}
              >
                <Trash2 size={16} aria-hidden="true" />
                {confirming ? `Confirm: delete ${plural(chosen.length, 'game')}` : 'Delete'}
              </Button>
              <Button onClick={stopSelecting}>Done</Button>
              {confirming && (
                <p className={styles.selectionNote} role="status">
                  Deletes the games, their analysis and the puzzles made from them (puzzles in a Woodpecker
                  set stay). Your stats and training plan stop counting them. This cannot be undone.
                </p>
              )}
            </div>
          ) : (
            <div className={styles.selectionBar}>
              <span className={styles.selectionCount}>
                {shown.length === records.length
                  ? plural(records.length, 'game')
                  : `${shown.length} of ${plural(records.length, 'game')}`}
              </span>
              <Button onClick={() => setSelecting(true)}>
                <CheckSquare size={15} aria-hidden="true" />
                Select
              </Button>
            </div>
          ))}
        {status === 'loading' ? (
          <p className={styles.empty}>Loading your games…</p>
        ) : status === 'error' ? (
          <p className={styles.empty}>Your saved games could not be read in this browser.</p>
        ) : records.length === 0 ? (
          <p className={styles.empty}>No games yet. Fetch them from Chess.com or paste a PGN.</p>
        ) : shown.length === 0 ? (
          <p className={styles.empty}>No game matches these filters.</p>
        ) : (
          <ul className={styles.games}>
            {shown.map((game) => (
              <GameRow
                key={game.id}
                game={game}
                running={analyser.phase === 'running' && analyser.gameId === game.id}
                selection={
                  selecting
                    ? {
                        checked: selected.has(game.id),
                        onToggle: () => setSelected((current) => toggleSelected(current, game.id)),
                      }
                    : null
                }
              />
            ))}
          </ul>
        )}
      </section>

      <aside className={cx(styles.panel, styles.import)} aria-label="Import">
        <ImportPanel {...gameImport} />
      </aside>

      <aside className={cx(styles.panel, styles.tools)} aria-label="Analysis and other sites">
        <section className={styles.analysis} aria-labelledby="analysis-title">
          <h2 id="analysis-title" className={styles.panelTitle}>
            Analysis
          </h2>
          <AnalysisChoice />
          <p className={cx(styles.analyser, analyser.phase === 'error' && styles.error)} aria-live="polite">
            {analyserText(analyser, queued, notQueued.length)}
          </p>
          {queued > 0 && (
            <div className={styles.later}>
              <span>Analysis runs while the app is open and keeps the processor busy.</span>
              <Button onClick={() => void holdAnalysis(waiting.map((game) => game.id))}>
                <Pause size={16} aria-hidden="true" />
                Pause
              </Button>
            </div>
          )}
          {notQueued.length > 0 && (
            <div className={styles.later}>
              <span>{plural(notQueued.length, 'game')} imported for later analysis.</span>
              <Button onClick={() => void queueAnalysis(notQueued.map((game) => game.id))}>
                <Cpu size={16} aria-hidden="true" />
                Analyse all
              </Button>
            </div>
          )}
          {outdated.length > 0 && (
            <div className={styles.later}>
              <span>
                {plural(outdated.length, 'game')} analysed before great moves were spotted. Analysing again
                takes about a minute and a half per game.
              </span>
              <Button onClick={() => void reanalyse(outdated.map((game) => game.id))}>
                <RefreshCw size={16} aria-hidden="true" />
                Analyse again
              </Button>
            </div>
          )}
        </section>
        <PgnPanel {...gameImport} />
      </aside>
    </div>
  )
}

interface GameRowProps {
  game: Game
  running: boolean
  /** While choosing games to delete, the row is a checkbox instead of a link. */
  selection: { checked: boolean; onToggle: () => void } | null
}

function GameRow({ game, running, selection }: GameRowProps) {
  const score = playerScore(game)
  const side = game.playerColor ?? 'white'
  const opponent = side === 'white' ? game.black : game.white
  const review = summaryOf(game)
  const progress = analysisProgress(game)
  const later = !game.analysisWanted && !review
  const accuracy = review?.accuracy[side]
  const counts = review?.counts[side]
  const errors = counts
    ? [
        counts.blunder > 0 && plural(counts.blunder, 'blunder'),
        counts.mistake > 0 && plural(counts.mistake, 'mistake'),
        counts.inaccuracy > 0 &&
          plural(counts.inaccuracy, 'inaccuracy').replace('inaccuracys', 'inaccuracies'),
      ].filter(Boolean)
    : []

  const body = (
    <>
      <span className={cx(styles.result, score === null ? styles.unknown : styles[`score${score * 2}`])}>
        {score === null ? game.result : RESULT[score]}
      </span>
      <span className={styles.details}>
        <span className={styles.opponent}>
          <span
            className={cx(styles.side, side === 'white' ? styles.white : styles.black)}
            aria-hidden="true"
          />
          vs {opponent.name}
          {opponent.rating !== null && <span className={styles.rating}> ({opponent.rating})</span>}
        </span>
        <span className={styles.meta}>
          {GAME_LABELS[game.timeClass]} · {plural(Math.ceil(game.moves.length / 2), 'move')}
          {game.playedAt > 0 && ` · ${formatDate(game.playedAt)}`}
        </span>
      </span>
      <span className={styles.verdict}>
        {review ? (
          <>
            <span className={styles.accuracy}>{accuracy == null ? '—' : `${Math.round(accuracy)}%`}</span>
            <span className={styles.meta}>{errors.length > 0 ? errors.join(' · ') : 'clean game'}</span>
          </>
        ) : later ? (
          <span className={styles.meta}>Not analysed yet</span>
        ) : (
          <>
            <span className={styles.meta}>
              {running ? 'Analysing…' : progress > 0 ? 'Paused' : 'Waiting'}
            </span>
            <ProgressBar value={progress} label="Analysis progress" />
          </>
        )}
      </span>
    </>
  )

  return (
    <li>
      {selection ? (
        <label className={cx(styles.game, styles.selectable, selection.checked && styles.selected)}>
          <input
            type="checkbox"
            className={styles.check}
            checked={selection.checked}
            onChange={selection.onToggle}
            aria-label={`Select the game against ${opponent.name}`}
          />
          {body}
        </label>
      ) : (
        <Link to={gamePath(game.id)} className={styles.game}>
          {body}
        </Link>
      )}
    </li>
  )
}
