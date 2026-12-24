import { useEffect } from 'react'
import { Check, Download } from 'lucide-react'
import { Link } from 'react-router'
import { install, usePwa } from '@/app/pwa'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import {
  historyStore as coordinatesHistoryStore,
  settingsStore as coordinatesSettingsStore,
} from '@/features/coordinates/persistence'
import { isAnalysed } from '@/features/games/model'
import { gamePath } from '@/features/games/paths'
import { summaryOf } from '@/features/games/review'
import { useGames } from '@/features/games/store'
import { chapterBoard } from '@/features/openings/chapterBoard'
import { chapterSide } from '@/features/openings/course'
import { chapterPath } from '@/features/openings/outline'
import { memoryStore } from '@/features/openings/persistence'
import { repertoireFor } from '@/features/openings/repertoire'
import { planSettingsStore } from '@/features/plan/persistence'
import { usePlan } from '@/features/plan/usePlan'
import { useTodayRows } from '@/features/plan/useTodayRows'
import { gameHistoryStore } from '@/features/play/persistence'
import { useProfiles } from '@/features/profiles/actions'
import { LevelCard } from '@/features/onboarding/components/LevelCard'
import { useLevelAsked } from '@/features/onboarding/useLevelAsked'
import { useNotice } from '@/features/entry/entry'
import { NoticeCard } from '@/features/entry/NoticeCard'
import { SignInCard } from '@/features/community/SignInCard'
import { Avatar } from '@/features/profiles/components/Avatar'
import { activeProfile } from '@/features/profiles/model'
import { dailyResultsStore } from '@/features/tactics/daily/persistence'
import { dayAt } from '@/features/tactics/daily/schedule'
import { mistakeReviewsStore } from '@/features/tactics/mistakes/persistence'
import { stormRunsStore } from '@/features/tactics/storm/persistence'
import { trainerProgressStore } from '@/features/tactics/trainer/persistence'
import { setsStore } from '@/features/woodpecker/persistence'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { cx } from '@/lib/cx'
import { keepData } from '@/lib/storage/keepData'
import type { CarryOn } from './carryOn'
import { greeting, trainingStreak, weekDays, weeklyMovers, type Mover, type WeekDay } from './summary'
import { useCarryOn } from './useCarryOn'
import styles from './HomePage.module.css'

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

const signed = (value: number, unit: string) =>
  `${value > 0 ? '+' : value < 0 ? '−' : '±'}${Math.abs(value)}${unit}`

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
  const [daily] = usePersistentState(dailyResultsStore)
  const [coordinates] = usePersistentState(coordinatesHistoryStore)
  const [maiaGames] = usePersistentState(gameHistoryStore)
  const { records: games } = useGames()
  const carryOn = useCarryOn(profile.level?.rating ?? null)
  const levelAsked = useLevelAsked()

  const woodpeckerAttempts = sets.flatMap((set) => set.cycles.flatMap((cycle) => cycle.attempts))
  const memories = Object.values(memory)
  const activity = [
    ...progress.history.map((round) => round.at),
    ...runs.map((run) => run.at),
    ...woodpeckerAttempts.flatMap((attempt) => (attempt.at === null ? [] : [attempt.at])),
    ...reviews.map((review) => review.at),
    ...Object.values(daily).map((result) => result.at),
    ...memories.flatMap((entry) => [entry.introducedAt, entry.lastReviewAt]),
    ...coordinates.map((round) => round.finishedAt),
    ...maiaGames.flatMap((game) => (game.endedAt === null ? [] : [game.endedAt])),
  ]
  const streak = trainingStreak(activity, now)
  const notice = useNotice(now)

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
        <Avatar profile={profile} size={40} />
        <h1 className={styles.title}>{greeting(profile.name, now)}</h1>
        {installable && (
          <Button
            className={styles.install}
            title="Open it in its own window, and train offline"
            onClick={() => void install()}
          >
            <Download size={16} aria-hidden="true" />
            Install
          </Button>
        )}
      </header>

      {/* One at a time, so the page keeps to one window. */}
      <div className={styles.nudge}>
        {notice !== null ? (
          <NoticeCard until={notice} />
        ) : levelAsked ? (
          <LevelCard />
        ) : (
          <SignInCard hasProgress={hasProgress} now={now} />
        )}
      </div>

      <div className={styles.top}>
        <CarryOnCard lesson={carryOn} />
        <TodayCard now={now} />
      </div>

      <div className={styles.bottom}>
        <StreakCard days={streak.days} week={weekDays(activity, now)} />

        <section className={styles.card} aria-labelledby="week-title">
          <h2 id="week-title" className={styles.cardTitle}>
            This Week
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

        <section className={styles.card} aria-labelledby="latest-title">
          <div className={styles.header}>
            <h2 id="latest-title" className={styles.cardTitle}>
              Latest Game
            </h2>
            {latest && latestReview ? (
              <Link to={gamePath(latest.id)} className={styles.more}>
                Review
              </Link>
            ) : (
              <Link to="/games" className={styles.more}>
                {games.length > 0 ? 'Your Games' : 'Import'}
              </Link>
            )}
          </div>
          {latest && latestReview ? (
            <>
              <p className={styles.game}>
                {latest.white.name} vs {latest.black.name} · {latest.result}
              </p>
              <p className={styles.muted}>
                {latestReview.accuracy[side] === null
                  ? ''
                  : `${Math.round(latestReview.accuracy[side])}% accuracy · `}
                {plural(latestReview.counts[side].blunder, 'blunder')},{' '}
                {plural(latestReview.counts[side].mistake, 'mistake')}
              </p>
            </>
          ) : (
            <p className={styles.muted}>
              {games.length > 0
                ? 'Analyse a game and its review shows here.'
                : 'Bring in your games, and your mistakes become puzzles.'}
            </p>
          )}
        </section>
      </div>
    </div>
  )
}

/** The next lesson on a small board; rated puzzles once every course is finished. */
function CarryOnCard({ lesson }: { lesson: CarryOn | null }) {
  const compiled =
    lesson &&
    repertoireFor(lesson.course).chapters.find(({ chapter }) => chapter.id === lesson.entry.chapter.id)
  const { fen, lastMove } = chapterBoard(compiled ?? undefined)
  const title = lesson ? lesson.entry.chapter.title : 'Puzzles'
  return (
    <section className={cx(styles.card, styles.carryOn)} aria-labelledby="carry-on-title">
      <div className={styles.board}>
        <Chessboard
          fen={fen}
          lastMove={lastMove ? [...lastMove] : null}
          orientation={lesson ? chapterSide(lesson.course, lesson.entry.chapter) : 'white'}
          label={title}
        />
      </div>
      <div className={styles.lesson}>
        <p className={styles.muted}>{lesson && !lesson.started ? 'Start here' : 'Carry on'}</p>
        <h2 id="carry-on-title" className={styles.lessonTitle}>
          {title}
        </h2>
        <p className={styles.muted}>
          {lesson
            ? `${lesson.course.title} · Lesson ${lesson.number} of ${lesson.total}`
            : 'You have finished every course'}
        </p>
        <ButtonLink
          to={lesson ? chapterPath(lesson.course.id, lesson.entry) : '/puzzles'}
          variant="primary"
          className={styles.continue}
        >
          {lesson && !lesson.started ? 'Start' : 'Continue'}
        </ButtonLink>
      </div>
    </section>
  )
}

/** The Training Plan's sessions, each opening its own trainer, and the Daily Puzzle. */
function TodayCard({ now }: { now: number }) {
  const [settings] = usePersistentState(planSettingsStore)
  const { plan, today } = usePlan(settings, now)
  const { rows, warmup } = useTodayRows(plan, today, now)
  const [daily] = usePersistentState(dailyResultsStore)
  const dailyDone = daily[dayAt(now)] !== undefined
  const next = rows.find(({ status }) => status !== 'done')
  return (
    <section className={cx(styles.card, styles.today)} aria-labelledby="today-title">
      <div className={styles.header}>
        <h2 id="today-title" className={styles.cardTitle}>
          Today
        </h2>
        <Link to="/plan" className={styles.more}>
          Training Plan
        </Link>
      </div>
      <ul className={styles.tasks}>
        {rows.map((row) => {
          const session = plan.find(({ kind }) => kind === row.id)
          return (
            <li key={row.id}>
              <Link
                to={session?.to ?? '/coordinates'}
                className={cx(styles.task, row === next && styles.next)}
                // The warm-up opens the coordinates trainer already set up for it.
                onClick={
                  session
                    ? undefined
                    : () => coordinatesSettingsStore.set((current) => ({ ...current, ...warmup.settings }))
                }
              >
                <span className={cx(styles.mark, row.status === 'done' && styles.done)} aria-hidden="true">
                  {row.status === 'done' && <Check size={12} strokeWidth={3} />}
                </span>
                {row.title}
                <span className={styles.minutes}>
                  {row.status === 'done' ? 'Done' : `${row.minutes} min`}
                </span>
              </Link>
            </li>
          )
        })}
        <li>
          <Link to="/daily" className={styles.task}>
            <span className={cx(styles.mark, dailyDone && styles.done)} aria-hidden="true">
              {dailyDone && <Check size={12} strokeWidth={3} />}
            </span>
            Daily Puzzle
            <span className={styles.minutes}>{dailyDone ? 'Done' : '2 min'}</span>
          </Link>
        </li>
      </ul>
    </section>
  )
}

const weekday = (at: number, style: 'narrow' | 'long') =>
  new Date(at).toLocaleDateString('en-GB', { weekday: style })

function StreakCard({ days, week }: { days: number; week: readonly WeekDay[] }) {
  return (
    <section className={styles.card} aria-labelledby="streak-title">
      <h2 id="streak-title" className={styles.cardTitle}>
        {days === 0 ? 'Start a Streak' : `${days} ${days === 1 ? 'Day' : 'Days'} in a Row`}
      </h2>
      <ol className={styles.week}>
        {week.map(({ at, trained, today }) => (
          <li
            key={at}
            className={cx(styles.day, trained && styles.trained, today && !trained && styles.dayNow)}
            aria-current={today ? 'date' : undefined}
          >
            <span aria-hidden="true">{weekday(at, 'narrow')}</span>
            <span className="visually-hidden">
              {weekday(at, 'long')}
              {trained ? ', trained' : ''}
            </span>
          </li>
        ))}
      </ol>
    </section>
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
