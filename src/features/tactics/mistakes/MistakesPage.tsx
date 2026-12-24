import { use, useState } from 'react'
import { ArrowLeft, Cpu, Play, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { KeyHint } from '@/components/ui/KeyHint'
import { StatTile } from '@/components/ui/StatTile'
import { FocusBar } from '@/components/ui/FocusBar'
import { useCompactShell } from '@/components/ui/focusBarSlot'
import { useBesideBoard } from '@/components/ui/useBesideBoard'
import { AnalyseButton } from '@/features/analysis/components/AnalyseButton'
import { gamePath } from '@/features/games/paths'
import { useOwnPuzzles } from '@/features/games/puzzles/store'
import { useGames } from '@/features/games/store'
import { applyMove } from '@/lib/chess/position'
import { parseUci } from '@/lib/chess/uci'
import { formatDate, formatSeconds } from '@/lib/format'
import { PuzzleBoard } from '../components/PuzzleBoard'
import { puzzleAnalysis } from '../puzzle'
import { usePuzzleLookup, type PuzzleLookup } from '../puzzleLookup'
import { loadPuzzlePool } from '../puzzlePool'
import { ideaThemes, themeName } from '../themeFilter'
import { ThemeIcon } from '../themeIcons'
import type { MissSource, PendingMistake } from './model'
import { useMistakeReview, usePendingMistakes, type ReviewScope } from './useMistakes'
import styles from './MistakesPage.module.css'

/** How many waiting puzzles the overview lists. */
const LIST_LIMIT = 40

/** The move in SAN, for telling the player what they played in the game. */
const sanOf = (fen: string, uci: string): string | null => {
  try {
    return applyMove(fen, parseUci(uci))?.san ?? null
  } catch {
    return null
  }
}

const SOURCE_LABELS: Readonly<Record<MissSource, string>> = {
  puzzles: 'puzzles',
  storm: 'storm',
  daily: 'daily',
  games: 'your game',
}

/**
 * Blunder puzzles: retry every puzzle you missed until you solve it, and the puzzles
 * Stockfish made from the mistakes in your own games.
 */
export function MistakesPage() {
  const pool = use(loadPuzzlePool())
  const lookup = usePuzzleLookup(pool)
  const [reviewing, setReviewing] = useState<ReviewScope | null>(null)
  if (!lookup) return <p className={styles.meta}>Loading your puzzles…</p>
  return reviewing ? (
    <ReviewSession lookup={lookup} scope={reviewing} onExit={() => setReviewing(null)} />
  ) : (
    <Overview lookup={lookup} onStart={setReviewing} />
  )
}

function Overview({ lookup, onStart }: { lookup: PuzzleLookup; onStart: (scope: ReviewScope) => void }) {
  const pending = usePendingMistakes(lookup)
  const { records: games } = useGames()
  const fromStorm = pending.filter((mistake) => mistake.sources.includes('storm')).length
  const fromPuzzles = pending.filter((mistake) => mistake.sources.includes('puzzles')).length
  const fromDaily = pending.filter((mistake) => mistake.sources.includes('daily')).length
  const missed = pending.filter((mistake) => mistake.sources.some((source) => source !== 'games')).length
  const fromGames = pending.filter((mistake) => mistake.sources.includes('games')).length
  const unanalysed = games.filter((game) => game.analysis?.completedAt == null).length

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>Blunder Puzzles</h1>
      </header>

      <div className={styles.sources}>
        <section className={styles.card} aria-labelledby="missed-title">
          <span className={styles.cardIcon} aria-hidden="true">
            <TriangleAlert size={22} />
          </span>
          <h2 id="missed-title" className={styles.cardTitle}>
            Missed puzzles
          </h2>
          <p className={styles.count}>{missed}</p>
          <p className={styles.meta}>
            {missed === 0
              ? 'Nothing to fix. Missed puzzles from Puzzles, Puzzle Storm and the Daily Puzzle will appear here.'
              : `${fromPuzzles} from puzzles · ${fromStorm} from Puzzle Storm${fromDaily > 0 ? ` · ${fromDaily} from the Daily Puzzle` : ''}`}
          </p>
          <Button variant="primary" disabled={missed === 0} onClick={() => onStart('lichess')}>
            <Play size={16} aria-hidden="true" />
            Start review
          </Button>
        </section>

        <section className={styles.card} aria-labelledby="games-title">
          <span className={styles.cardIcon} aria-hidden="true">
            <Cpu size={22} />
          </span>
          <h2 id="games-title" className={styles.cardTitle}>
            From your games
          </h2>
          <p className={styles.count}>{fromGames}</p>
          <p className={styles.meta}>
            {games.length === 0 ? (
              <>
                <Link to="/games">Import your games</Link> and Stockfish turns your mistakes into puzzles.
              </>
            ) : unanalysed > 0 ? (
              `Your mistakes, as puzzles. ${unanalysed} ${unanalysed === 1 ? 'game is' : 'games are'} still being analysed.`
            ) : (
              'Your mistakes, as puzzles: find the move you missed.'
            )}
          </p>
          <Button variant="primary" disabled={fromGames === 0} onClick={() => onStart('games')}>
            <Play size={16} aria-hidden="true" />
            Start review
          </Button>
        </section>
      </div>

      {pending.length > 0 && (
        <section aria-labelledby="queue-title" className={styles.queue}>
          <h2 id="queue-title" className={styles.queueTitle}>
            Waiting for review
          </h2>
          <ul className={styles.list}>
            {pending.slice(0, LIST_LIMIT).map((mistake) => (
              <MistakeRow key={mistake.puzzleId} mistake={mistake} lookup={lookup} />
            ))}
          </ul>
          {pending.length > LIST_LIMIT && (
            <p className={styles.meta}>and {pending.length - LIST_LIMIT} more, longest-waiting first.</p>
          )}
        </section>
      )}
    </div>
  )
}

function MistakeRow({ mistake, lookup }: { mistake: PendingMistake; lookup: PuzzleLookup }) {
  const puzzle = lookup.get(mistake.puzzleId)
  if (!puzzle) return null
  const ideas = ideaThemes(puzzle.themes)
  return (
    <li className={styles.row}>
      <span className={styles.rowIcon} aria-hidden="true">
        <ThemeIcon theme={ideas[0] ?? ''} size={16} />
      </span>
      <span className={styles.rowRating}>{puzzle.rating}</span>
      <span className={styles.rowThemes}>{ideas.slice(0, 3).map(themeName).join(', ') || 'Puzzle'}</span>
      <span className={styles.rowMeta}>
        {mistake.misses > 1 && <span className={styles.badge}>missed {mistake.misses}×</span>}
        {mistake.sources.map((source) => (
          <span key={source} className={styles.badge}>
            {SOURCE_LABELS[source]}
          </span>
        ))}
        <span>{formatDate(mistake.lastMissAt)}</span>
      </span>
    </li>
  )
}

function ReviewSession({
  lookup,
  scope,
  onExit,
}: {
  lookup: PuzzleLookup
  scope: ReviewScope
  onExit: () => void
}) {
  const [assistsSlot, setAssistsSlot] = useState<HTMLDivElement | null>(null)
  const [statusSlot, setStatusSlot] = useState<HTMLDivElement | null>(null)
  const beside = useBesideBoard()
  const compact = useCompactShell()
  const review = useMistakeReview(lookup, scope)
  const { puzzle, line, finished, tally } = review
  const { records: ownPuzzles } = useOwnPuzzles()
  const own = puzzle ? ownPuzzles.find((entry) => entry.id === puzzle.id) : undefined
  const played = own && line ? sanOf(line.startFen, own.playedMove) : null

  if (!puzzle || !line) {
    return (
      <div className={styles.done}>
        <h1 className={styles.title}>All fixed</h1>
        <p className={styles.lead}>
          {tally.fixed > 0
            ? `You cleared ${tally.fixed} ${tally.fixed === 1 ? 'puzzle' : 'puzzles'} this session.`
            : 'No missed puzzles are waiting.'}
        </p>
        <div className={styles.actions}>
          <ButtonLink to="/puzzles" variant="primary">
            Keep solving
          </ButtonLink>
          <Button onClick={onExit}>Back</Button>
        </div>
      </div>
    )
  }

  const heading = scope === 'games' ? 'From your games' : 'Missed puzzles'

  return (
    <>
      <FocusBar
        back={{ onClick: onExit, label: 'Blunder Puzzles' }}
        title={heading}
        progress={`${review.remaining} left`}
      />
      <BoardLayout
        label="Puzzle"
        order={compact ? ['board', 'right', 'left'] : ['board', 'left', 'right']}
        fill
        left={{
          label: 'Review',
          content: (
            <>
              {!compact && (
                <header className={styles.header}>
                  <button type="button" className={styles.back} onClick={onExit}>
                    <ArrowLeft size={16} aria-hidden="true" />
                    Blunder Puzzles
                  </button>
                  <h1 className={styles.reviewTitle}>{heading}</h1>
                </header>
              )}
              {beside && <div ref={setStatusSlot} />}
            </>
          ),
        }}
        right={{
          label: 'Results',
          content: (
            <>
              <dl className={styles.stats}>
                <StatTile label="Left" value={review.remaining} />
                <StatTile label="Fixed" value={tally.fixed} tone={tally.fixed > 0 ? 'success' : 'neutral'} />
              </dl>
              {finished && (
                <div className={styles.result} role="status">
                  <p className={finished.solved ? styles.solved : styles.failed}>
                    {finished.solved ? 'Fixed' : 'Missed again'} in {formatSeconds(finished.ms)}
                  </p>
                  <p className={styles.meta}>
                    {finished.solved
                      ? 'Cleared from your blunder puzzles.'
                      : 'It will come back after the others.'}
                  </p>
                  <p className={styles.meta}>
                    Puzzle rated {puzzle.rating}
                    {ideaThemes(puzzle.themes).length > 0 && (
                      <> · {ideaThemes(puzzle.themes).slice(0, 4).map(themeName).join(', ')}</>
                    )}
                  </p>
                  {own && played && <p className={styles.meta}>In your game you played {played}.</p>}
                  <AnalyseButton
                    block
                    game={puzzleAnalysis(line)}
                    title={own ? 'A position from your game' : `Puzzle ${puzzle.id}`}
                  />
                  {own ? (
                    <Link className={styles.meta} to={gamePath(own.gameId)}>
                      See the whole game
                    </Link>
                  ) : (
                    <a
                      className={styles.meta}
                      href={`https://lichess.org/training/${puzzle.id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      This puzzle on Lichess ↗
                    </a>
                  )}
                </div>
              )}
              <ActionBar
                label="Puzzle controls"
                start={<div ref={setAssistsSlot} className={styles.assists} />}
              >
                {review.awaitingNext && (
                  <Button variant="primary" onClick={review.next}>
                    Next <KeyHint>Enter</KeyHint>
                  </Button>
                )}
              </ActionBar>
            </>
          ),
        }}
      >
        <PuzzleBoard
          key={`${puzzle.id}-${review.attempt}`}
          line={line}
          assistsTarget={assistsSlot}
          statusTarget={statusSlot}
          onFinish={review.onFinish}
        />
      </BoardLayout>
    </>
  )
}
