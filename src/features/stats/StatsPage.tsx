import { use, useMemo } from 'react'
import { Link } from 'react-router'
import { StatTile } from '@/components/ui/StatTile'
import { historyStore, squareBookStore } from '@/features/coordinates/persistence'
import { coordinateStats } from '@/features/coordinates/progress'
import { GAME_LABELS } from '@/features/games/model'
import { useGames } from '@/features/games/store'
import { openingCards } from '@/features/openings/courses'
import { loadOpeningNames, type OpeningNames } from '@/features/openings/openingNames'
import { memoryStore } from '@/features/openings/persistence'
import { gameHistoryStore } from '@/features/play/persistence'
import { overallRecord } from '@/features/play/stats'
import { useProfiles } from '@/features/profiles/actions'
import { Avatar } from '@/features/profiles/components/Avatar'
import { activeProfile } from '@/features/profiles/model'
import { isProvisional } from '@/features/tactics/trainer/glicko'
import { trainerProgressStore } from '@/features/tactics/trainer/persistence'
import { setsStore } from '@/features/woodpecker/persistence'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { AccuracyChart } from './AccuracyChart'
import {
  gameStats,
  latestRatings,
  openingStats,
  puzzleStats,
  woodpeckerStats,
  type ScoreLine,
} from './summary'
import { useGameOpenings } from './useGameOpenings'
import styles from './StatsPage.module.css'
import { WOODPECKER_PATH } from '@/features/woodpecker/paths'

/** Opening names are a nicety here: if they fail to load, the page shows everything else. */
const openingNames: Promise<OpeningNames | null> = loadOpeningNames().catch(() => null)

const percent = (fraction: number | null) => (fraction === null ? '—' : `${Math.round(fraction * 100)}%`)
const accuracyText = (accuracy: number | null) => (accuracy === null ? '—' : `${Math.round(accuracy)}%`)
const oneDecimal = (value: number | null) => (value === null ? '—' : value.toFixed(1))
const signed = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(Math.round(value))}`
const record = ({ wins, draws, losses }: ScoreLine) => `${wins}–${draws}–${losses}`

/** One page with how every part of training is going. */
export function StatsPage() {
  const names = use(openingNames)
  const profile = activeProfile(useProfiles())
  const now = useWallClock()
  const { records: games } = useGames()
  const [progress] = usePersistentState(trainerProgressStore)
  const [sets] = usePersistentState(setsStore)
  const [memory] = usePersistentState(memoryStore)
  const [maiaGames] = usePersistentState(gameHistoryStore)
  const [coordinateRounds] = usePersistentState(historyStore)
  const [squareBook] = usePersistentState(squareBookStore)

  const { openingOf, pending: openingsPending } = useGameOpenings(games, names)
  const played = useMemo(() => gameStats(games, openingOf), [games, openingOf])
  const ratings = useMemo(() => latestRatings(games), [games])
  const puzzles = puzzleStats(progress.glicko.rating, progress.history, now)
  const woodpecker = woodpeckerStats(sets)
  const cards = useMemo(() => openingCards(), [])
  const openings = openingStats(cards, memory, now)
  const maia = overallRecord(maiaGames)
  const coordinates = useMemo(
    () => coordinateStats(coordinateRounds, squareBook),
    [coordinateRounds, squareBook],
  )
  const goal = profile.ratingGoal

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <Avatar profile={profile} size={48} />
        <div>
          <h1 className={styles.title}>{profile.name}’s stats</h1>
          <p className={styles.lead}>
            {goal ? `Working towards ${goal}.` : 'Set a rating goal on your profile to track it here.'}{' '}
            <Link to="/profile">Edit profile</Link>
          </p>
        </div>
      </header>

      {ratings.length > 0 && (
        <dl className={styles.tiles}>
          {ratings.map(({ timeClass, rating }) => (
            <StatTile
              key={timeClass}
              label={`Chess.com ${GAME_LABELS[timeClass].toLowerCase()}`}
              value={
                <>
                  {rating}
                  {goal && (
                    <span className={styles.toGo}>
                      {' '}
                      {rating >= goal ? '✓ goal' : `${goal - rating} to go`}
                    </span>
                  )}
                </>
              }
            />
          ))}
        </dl>
      )}

      <section className={styles.card} aria-labelledby="games-stats">
        <h2 id="games-stats" className={styles.cardTitle}>
          Your Games <Link to="/games">Open</Link>
        </h2>
        {played.played === 0 ? (
          <p className={styles.empty}>Import your games to see your results, accuracy and openings.</p>
        ) : (
          <>
            <dl className={styles.tiles}>
              <StatTile label="Games" value={played.played} />
              <StatTile label="Score" value={percent(played.overall.score)} />
              <StatTile label="Accuracy" value={accuracyText(played.averageAccuracy)} />
              <StatTile label="Last 10" value={accuracyText(played.recentAccuracy)} />
              <StatTile label="Blunders a game" value={oneDecimal(played.blundersPerGame)} />
              <StatTile label="Mistakes a game" value={oneDecimal(played.mistakesPerGame)} />
            </dl>
            <AccuracyChart points={played.accuracyTrend} />
            {played.analysed < played.played && (
              <p className={styles.empty}>
                Accuracy covers the {played.analysed} of {played.played} games analysed so far.
              </p>
            )}
            <div className={styles.tables}>
              <ScoreTable
                caption="By speed"
                rowHeader="Speed"
                rows={played.byTimeClass.map((line) => ({ label: GAME_LABELS[line.timeClass], line }))}
              />
              {openingsPending > 0 && (
                <p className={styles.note} aria-live="polite">
                  Naming the openings of your games… {openingsPending} to go.
                </p>
              )}
              {played.byOpening.length > 0 && (
                <ScoreTable
                  caption="By opening"
                  rowHeader="Opening"
                  rows={played.byOpening
                    .slice(0, 8)
                    .map((line) => ({ label: line.name, detail: line.eco, line }))}
                />
              )}
            </div>
          </>
        )}
      </section>

      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="puzzle-stats">
          <h2 id="puzzle-stats" className={styles.cardTitle}>
            Puzzles <Link to="/puzzles/dashboard">Dashboard</Link>
          </h2>
          <dl className={styles.tiles}>
            <StatTile
              label="Rating"
              value={`${Math.round(puzzles.rating)}${isProvisional(progress.glicko) ? '?' : ''}`}
            />
            <StatTile
              label="30 days"
              value={puzzles.change30d === null ? '—' : signed(puzzles.change30d)}
              tone={puzzles.change30d === null ? 'neutral' : puzzles.change30d >= 0 ? 'success' : 'danger'}
            />
            <StatTile label="Solved" value={percent(puzzles.solveRate)} />
            <StatTile label="Played" value={puzzles.attempted} />
          </dl>
        </section>

        <section className={styles.card} aria-labelledby="woodpecker-stats">
          <h2 id="woodpecker-stats" className={styles.cardTitle}>
            Woodpecker <Link to={WOODPECKER_PATH}>Sets</Link>
          </h2>
          <dl className={styles.tiles}>
            <StatTile label="Sets" value={woodpecker.sets} />
            <StatTile label="Cycles done" value={woodpecker.cyclesCompleted} />
            <StatTile label="Puzzles solved" value={woodpecker.puzzlesSolved} />
          </dl>
          {woodpecker.current && (
            <p className={styles.empty}>
              {woodpecker.current.name}: cycle {woodpecker.current.cycle} of {woodpecker.current.of},{' '}
              {woodpecker.current.done}/{woodpecker.current.total} done
              {woodpecker.current.accuracy !== null && `, ${woodpecker.current.accuracy}% right`}.
            </p>
          )}
        </section>

        {openings.total > 0 && (
          <section className={styles.card} aria-labelledby="opening-stats">
            <h2 id="opening-stats" className={styles.cardTitle}>
              Openings <Link to="/openings/review">Review</Link>
            </h2>
            <dl className={styles.tiles}>
              <StatTile label="Moves learnt" value={`${openings.learnt}/${openings.total}`} />
              <StatTile label="Due now" value={openings.due} tone={openings.due > 0 ? 'danger' : 'neutral'} />
            </dl>
          </section>
        )}

        <section className={styles.card} aria-labelledby="coordinate-stats">
          <h2 id="coordinate-stats" className={styles.cardTitle}>
            Coordinates <Link to="/coordinates">Train</Link>
          </h2>
          {coordinates.rounds === 0 ? (
            <p className={styles.empty}>Play a round to see your accuracy and the squares you know.</p>
          ) : (
            <>
              <dl className={styles.tiles}>
                <StatTile label="Rounds" value={coordinates.rounds} />
                <StatTile
                  label="Last 20 rounds"
                  value={coordinates.recentAccuracy === null ? '—' : `${coordinates.recentAccuracy}%`}
                />
                <StatTile
                  label="Change"
                  value={coordinates.change === null ? '—' : signed(coordinates.change)}
                  tone={
                    coordinates.change === null ? 'neutral' : coordinates.change >= 0 ? 'success' : 'danger'
                  }
                />
                <StatTile label="Solid as White" value={`${coordinates.solid.white}/64`} />
                <StatTile label="Solid as Black" value={`${coordinates.solid.black}/64`} />
              </dl>
              <AccuracyChart points={coordinates.trend} subject="coordinate rounds" />
            </>
          )}
        </section>

        <section className={styles.card} aria-labelledby="maia-stats">
          <h2 id="maia-stats" className={styles.cardTitle}>
            Against Maia <Link to="/play">Play</Link>
          </h2>
          <dl className={styles.tiles}>
            <StatTile label="Games" value={maia.played} />
            <StatTile label="Score" value={maia.played === 0 ? '—' : percent(maia.score)} />
            <StatTile label="Performance" value={maia.performance ?? '—'} />
          </dl>
        </section>
      </div>
    </div>
  )
}

function ScoreTable({
  caption,
  rowHeader,
  rows,
}: {
  caption: string
  rowHeader: string
  rows: readonly { label: string; detail?: string; line: ScoreLine }[]
}) {
  return (
    <table className={styles.table}>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{rowHeader}</th>
          <th scope="col">Games</th>
          <th scope="col">W–D–L</th>
          <th scope="col">Score</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ label, detail, line }) => (
          <tr key={label}>
            <th scope="row">
              {label}
              {detail && <span className={styles.detail}> {detail}</span>}
            </th>
            <td>{line.played}</td>
            <td>{record(line)}</td>
            <td>{percent(line.score)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
