import { useEffect, useMemo } from 'react'
import {
  BookOpen,
  Bird,
  CircleCheck,
  Circle,
  Download,
  Flame,
  Puzzle,
  Swords,
  TrendingUp,
} from 'lucide-react'
import { Link } from 'react-router'
import { install, usePwa } from '@/app/pwa'
import { Button } from '@/components/ui/Button'
import { historyStore as coordinatesHistoryStore } from '@/features/coordinates/persistence'
import { isAnalysed } from '@/features/games/model'
import { gamePath } from '@/features/games/paths'
import { useOwnPuzzles } from '@/features/games/puzzles/store'
import { summaryOf } from '@/features/games/review'
import { useGames } from '@/features/games/store'
import { openingCards } from '@/features/openings/courses'
import { memoryStore } from '@/features/openings/persistence'
import { gameHistoryStore } from '@/features/play/persistence'
import { useProfiles } from '@/features/profiles/actions'
import { LevelCard } from '@/features/onboarding/components/LevelCard'
import { Avatar } from '@/features/profiles/components/Avatar'
import { activeProfile } from '@/features/profiles/model'
import { openingStats } from '@/features/stats/summary'
import { collectMisses, pendingMistakes } from '@/features/tactics/mistakes/model'
import { mistakeReviewsStore } from '@/features/tactics/mistakes/persistence'
import { stormRunsStore } from '@/features/tactics/storm/persistence'
import { trainerProgressStore } from '@/features/tactics/trainer/persistence'
import { isSetComplete } from '@/features/woodpecker/model'
import { setsStore } from '@/features/woodpecker/persistence'
import { isTrainingDay, todayProgress } from '@/features/woodpecker/schedule'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { cx } from '@/lib/cx'
import { keepData } from '@/lib/storage/keepData'
import { formatDate } from '@/lib/format'
import { greeting, todayTasks, trainingStreak, weeklyMovers, type Mover } from './summary'
import styles from './HomePage.module.css'
import { WOODPECKER_PATH } from '@/features/woodpecker/paths'

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

const signed = (value: number, unit: string) =>
  `${value > 0 ? '+' : value < 0 ? '−' : '±'}${Math.abs(value)}${unit}`

const LINKS = [
  { to: '/puzzles', label: 'Puzzles', icon: Puzzle },
  { to: WOODPECKER_PATH, label: 'Woodpecker', icon: Bird },
  { to: '/courses', label: 'Courses', icon: BookOpen },
  { to: '/games', label: 'Your games', icon: Swords },
  { to: '/stats', label: 'Your stats', icon: TrendingUp },
] as const

/** The start page: what today asks for, how the week went, and the way back into training. */
export function HomePage() {
  const profile = activeProfile(useProfiles())
  const { installable } = usePwa()
  const now = useWallClock()
  const [progress] = usePersistentState(trainerProgressStore)
  const [runs] = usePersistentState(stormRunsStore)
  const [sets] = usePersistentState(setsStore)
  const [memory] = usePersistentState(memoryStore)
  const [reviews] = usePersistentState(mistakeReviewsStore)
  const [coordinates] = usePersistentState(coordinatesHistoryStore)
  const [maiaGames] = usePersistentState(gameHistoryStore)
  const { records: games } = useGames()
  const { records: gamePuzzles } = useOwnPuzzles()
  const cards = useMemo(() => openingCards(), [])

  const openings = openingStats(cards, memory, now)
  const blunders = pendingMistakes(collectMisses(progress.history, runs, gamePuzzles), reviews).length
  const tasks = todayTasks({
    woodpecker: sets
      .filter((set) => set.schedule && !isSetComplete(set) && isTrainingDay(set.schedule, now))
      .map((set) => {
        const today = todayProgress(set, set.schedule ?? { perDay: 0, days: [] }, now)
        return { id: set.id, name: set.name, done: today.done, goal: today.goal }
      }),
    openings,
    blunderPuzzles: blunders,
    games: { imported: games.length, waiting: games.filter((game) => !isAnalysed(game)).length },
  })

  const woodpeckerAttempts = sets.flatMap((set) => set.cycles.flatMap((cycle) => cycle.attempts))
  const memories = Object.values(memory)
  const activity = [
    ...progress.history.map((round) => round.at),
    ...runs.map((run) => run.at),
    ...woodpeckerAttempts.flatMap((attempt) => (attempt.at === null ? [] : [attempt.at])),
    ...reviews.map((review) => review.at),
    ...memories.flatMap((entry) => [entry.introducedAt, entry.lastReviewAt]),
    ...coordinates.map((round) => round.finishedAt),
    ...maiaGames.flatMap((game) => (game.endedAt === null ? [] : [game.endedAt])),
  ]
  const streak = trainingStreak(activity, now)

  // Asked only once there is progress to lose: Firefox shows the player a prompt for it.
  const hasProgress = activity.length > 0 || games.length > 0
  useEffect(() => {
    if (hasProgress) void keepData()
  }, [hasProgress])

  const analysed = games.filter(isAnalysed)
  const movers = weeklyMovers(
    {
      puzzleRounds: progress.history,
      puzzleRating: progress.glicko.rating,
      gameAccuracies: analysed.flatMap((game) => {
        const accuracy = game.playerColor ? summaryOf(game)?.accuracy[game.playerColor] : null
        return accuracy == null ? [] : [{ at: game.playedAt, accuracy }]
      }),
      solvedAt: [
        ...progress.history.filter((round) => round.solved).map((round) => round.at),
        ...woodpeckerAttempts.flatMap((attempt) =>
          attempt.solved && attempt.at !== null ? [attempt.at] : [],
        ),
        ...reviews.filter((review) => review.solved).map((review) => review.at),
      ],
      learntAt: memories.map((entry) => entry.introducedAt),
    },
    now,
  )

  const latest = analysed[0]
  const latestReview = latest ? summaryOf(latest) : null
  const side = latest?.playerColor ?? 'white'

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <Avatar profile={profile} size={52} />
        <div>
          <h1 className={styles.title}>{greeting(profile.name, now)}</h1>
          <p className={styles.lead}>
            {streak.days === 0
              ? 'Every day you train counts. Start a streak today.'
              : streak.trainedToday
                ? `You have trained ${streak.days} ${streak.days === 1 ? 'day' : 'days'} in a row. Well done today.`
                : `A ${streak.days}-day streak: train today to keep it going.`}
          </p>
        </div>
      </header>

      <LevelCard />

      <div className={styles.layout}>
        <section className={styles.card} aria-labelledby="today-title">
          <h2 id="today-title" className={styles.cardTitle}>
            Today
          </h2>
          {tasks.length === 0 ? (
            <p className={styles.muted}>
              Nothing scheduled. Set a daily goal on a <Link to={WOODPECKER_PATH}>Woodpecker set</Link>, and
              it will appear here.
            </p>
          ) : (
            <ul className={styles.tasks}>
              {tasks.map((task) => (
                <li key={task.id}>
                  <Link to={task.to} className={cx(styles.task, task.done && styles.done)}>
                    {task.done ? (
                      <CircleCheck size={20} className={styles.check} aria-hidden="true" />
                    ) : (
                      <Circle size={20} className={styles.open} aria-hidden="true" />
                    )}
                    <span className={styles.taskText}>
                      <span className={styles.taskLabel}>{task.label}</span>
                      <span className={styles.muted}>{task.detail}</span>
                    </span>
                    <span className="visually-hidden">{task.done ? ' (done)' : ' (to do)'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className={styles.side}>
          <section className={cx(styles.card, styles.streak)} aria-label="Training streak">
            <Flame
              size={28}
              className={streak.days > 0 ? styles.flame : styles.flameOff}
              aria-hidden="true"
            />
            <p className={styles.streakCount}>{streak.days}</p>
            <p className={styles.muted}>{streak.days === 1 ? 'day in a row' : 'days in a row'}</p>
          </section>

          <section className={styles.card} aria-labelledby="week-title">
            <h2 id="week-title" className={styles.cardTitle}>
              This week
            </h2>
            {movers.length === 0 ? (
              <p className={styles.muted}>Train this week and your progress shows here.</p>
            ) : (
              <dl className={styles.movers}>
                {movers.map((mover) => (
                  <MoverRow key={mover.id} mover={mover} />
                ))}
              </dl>
            )}
          </section>
        </div>
      </div>

      {latest && latestReview && (
        <section className={styles.card} aria-labelledby="latest-title">
          <h2 id="latest-title" className={styles.cardTitle}>
            Your latest game
          </h2>
          <Link to={gamePath(latest.id)} className={styles.game}>
            <span className={styles.gameTitle}>
              {latest.white.name} vs {latest.black.name} · {latest.result}
            </span>
            <span className={styles.muted}>
              {latest.playedAt > 0 && `${formatDate(latest.playedAt)} · `}
              {latestReview.accuracy[side] === null
                ? ''
                : `${Math.round(latestReview.accuracy[side])}% accuracy · `}
              {plural(latestReview.counts[side].blunder, 'blunder')},{' '}
              {plural(latestReview.counts[side].mistake, 'mistake')}
            </span>
          </Link>
        </section>
      )}

      {installable && (
        <section className={cx(styles.card, styles.install)} aria-labelledby="install-title">
          <div>
            <h2 id="install-title" className={styles.cardTitle}>
              Install Castle Vision
            </h2>
            <p className={styles.muted}>Open it like an app, in its own window, and train offline.</p>
          </div>
          <Button variant="primary" onClick={() => void install()}>
            <Download size={16} aria-hidden="true" />
            Install
          </Button>
        </section>
      )}

      <nav className={styles.links} aria-label="Training">
        {LINKS.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className={styles.link}>
            <Icon size={20} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  )
}

function MoverRow({ mover }: { mover: Mover }) {
  const { label, value, unit, change } = mover
  return (
    <div className={styles.mover}>
      <dt className={styles.muted}>{label}</dt>
      <dd className={styles.moverValue}>
        {value}
        {unit}
        {change !== null && (
          <span className={cx(styles.change, change > 0 ? styles.up : change < 0 ? styles.down : undefined)}>
            {signed(change, unit)}
          </span>
        )}
      </dd>
    </div>
  )
}
