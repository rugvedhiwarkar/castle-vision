import { use, useMemo, useState } from 'react'
import { TriangleAlert, Zap } from 'lucide-react'
import { Link } from 'react-router'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { StatTile } from '@/components/ui/StatTile'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { usePendingMistakes } from '../mistakes/useMistakes'
import { usePuzzleLookup } from '../puzzleLookup'
import { loadPuzzlePool } from '../puzzlePool'
import { stormRecords, stormRunsStore } from '../storm/persistence'
import { themeName } from '../themeFilter'
import { ThemeIcon } from '../themeIcons'
import { themeTrainerPath } from '../themeQuery'
import { DEFAULT_GLICKO, isProvisional } from '../trainer/glicko'
import { trainerProgressStore } from '../trainer/persistence'
import { RatingChart } from './RatingChart'
import {
  MIN_THEME_ROUNDS,
  PERIODS,
  roundsInPeriod,
  strengthsAndWeaknesses,
  summarizePeriod,
  themeStats,
  type PeriodId,
  type ThemeStats,
} from './stats'
import styles from './DashboardPage.module.css'

const PERIOD_OPTIONS = PERIODS.map(({ id, label }) => ({ value: id, label }))

const signed = (value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(Math.round(value))}`
const percent = (rate: number | null) => (rate === null ? '—' : `${Math.round(rate * 100)}%`)

/** Puzzle dashboard, after lichess.org/training/dashboard: how training is going, and where to look next. */
export function DashboardPage() {
  const pool = use(loadPuzzlePool())
  const [period, setPeriod] = useState<PeriodId>('30d')
  const [progress] = usePersistentState(trainerProgressStore)
  const [runs] = usePersistentState(stormRunsStore)
  const pending = usePendingMistakes(usePuzzleLookup(pool))
  const now = useWallClock()
  const { glicko, history } = progress

  const view = useMemo(() => {
    const rounds = roundsInPeriod(history, period, now)
    const firstInPeriod = rounds[0]
    // The rating going into the period: after the round just before it, else the starting rating.
    const before = firstInPeriod ? history[history.indexOf(firstInPeriod) + 1] : undefined
    const summary = summarizePeriod(rounds, before?.rating ?? DEFAULT_GLICKO.rating)
    const themes = themeStats(rounds, (id) => pool.byId.get(id)?.themes)
    return { rounds, summary, themes, ...strengthsAndWeaknesses(themes, summary.performance) }
  }, [history, period, now, pool])

  const storm = stormRecords(runs, now)
  const { rounds, summary, themes, strengths, weaknesses } = view

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>puzzle dashboard</h1>
        <p className={styles.lead}>How your puzzle training is going, and which themes need work.</p>
      </header>

      <SegmentedControl
        label="Period"
        hideLabel
        value={period}
        options={PERIOD_OPTIONS}
        onChange={setPeriod}
      />

      <dl className={styles.tiles}>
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
          label="Change"
          value={summary.ratingChange === null ? '—' : signed(summary.ratingChange)}
          tone={summary.ratingChange === null ? 'neutral' : summary.ratingChange >= 0 ? 'success' : 'danger'}
        />
        <StatTile label="Played" value={summary.played} />
        <StatTile label="Solved" value={percent(summary.solveRate)} />
        <StatTile label="Performance" value={summary.performance ?? '—'} />
      </dl>

      {rounds.length === 0 ? (
        <section className={styles.empty}>
          <p>No rated puzzles in this period yet.</p>
          <ButtonLink to="/puzzles" variant="primary">
            solve puzzles
          </ButtonLink>
        </section>
      ) : (
        <>
          <section className={styles.card} aria-labelledby="rating-title">
            <h2 id="rating-title" className={styles.cardTitle}>
              rating
            </h2>
            <RatingChart points={rounds} />
          </section>

          <div className={styles.split}>
            <ThemeList
              id="strengths"
              title="strengths"
              empty={`Themes you beat your overall performance in appear here after ${MIN_THEME_ROUNDS} puzzles.`}
              stats={strengths}
            />
            <ThemeList
              id="weaknesses"
              title="needs work"
              empty={`Themes below your overall performance appear here after ${MIN_THEME_ROUNDS} puzzles.`}
              stats={weaknesses}
            />
          </div>

          <section className={styles.card} aria-labelledby="themes-title">
            <h2 id="themes-title" className={styles.cardTitle}>
              every theme
            </h2>
            <ThemeTable stats={themes} />
          </section>
        </>
      )}

      <div className={styles.split}>
        <section className={styles.card} aria-labelledby="storm-title">
          <h2 id="storm-title" className={styles.cardTitle}>
            <Zap size={16} aria-hidden="true" /> puzzle storm
          </h2>
          <dl className={styles.miniTiles}>
            <StatTile label="Today" value={storm.today ?? '—'} />
            <StatTile label="Best" value={storm.allTime ?? '—'} />
            <StatTile label="Runs" value={storm.runs} />
          </dl>
          <Link to="/puzzles/storm" className={styles.link}>
            Play Puzzle Storm →
          </Link>
        </section>
        <section className={styles.card} aria-labelledby="mistakes-title">
          <h2 id="mistakes-title" className={styles.cardTitle}>
            <TriangleAlert size={16} aria-hidden="true" /> blunder puzzles
          </h2>
          <p className={styles.bigNumber}>{pending.length}</p>
          <p className={styles.meta}>missed puzzles waiting to be fixed</p>
          <Link to="/puzzles/mistakes" className={styles.link}>
            Review them →
          </Link>
        </section>
      </div>
    </div>
  )
}

function ThemeList({
  id,
  title,
  empty,
  stats,
}: {
  id: string
  title: string
  empty: string
  stats: readonly ThemeStats[]
}) {
  return (
    <section className={styles.card} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={styles.cardTitle}>
        {title}
      </h2>
      {stats.length === 0 ? (
        <p className={styles.meta}>{empty}</p>
      ) : (
        <ul className={styles.themeList}>
          {stats.map((stat) => (
            <li key={stat.theme}>
              <Link to={themeTrainerPath({ themes: [stat.theme], match: 'any' })} className={styles.themeRow}>
                <span className={styles.themeIcon} aria-hidden="true">
                  <ThemeIcon theme={stat.theme} size={16} />
                </span>
                <span className={styles.themeName}>{themeName(stat.theme)}</span>
                <span className={styles.themeValue}>{stat.performance}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Every theme played, with solved share as a bar; the numbers are also in the table text. */
function ThemeTable({ stats }: { stats: readonly ThemeStats[] }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Theme</th>
            <th scope="col" className={styles.numeric}>
              Played
            </th>
            <th scope="col">Solved</th>
            <th scope="col" className={styles.numeric}>
              Performance
            </th>
          </tr>
        </thead>
        <tbody>
          {stats.map((stat) => (
            <tr key={stat.theme}>
              <th scope="row">
                <Link
                  to={themeTrainerPath({ themes: [stat.theme], match: 'any' })}
                  className={styles.tableTheme}
                >
                  <ThemeIcon theme={stat.theme} size={14} aria-hidden="true" />
                  {themeName(stat.theme)}
                </Link>
              </th>
              <td className={styles.numeric}>{stat.played}</td>
              <td>
                <span className={styles.barCell} title={`${stat.solved} of ${stat.played} solved`}>
                  <span className={styles.barTrack} aria-hidden="true">
                    <span className={styles.bar} style={{ width: `${stat.solveRate * 100}%` }} />
                  </span>
                  {percent(stat.solveRate)}
                </span>
              </td>
              <td className={styles.numeric}>
                {stat.played >= MIN_THEME_ROUNDS ? stat.performance : <span className={styles.meta}>—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
