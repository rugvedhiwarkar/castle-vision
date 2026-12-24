import { useEffect, useState, type CSSProperties } from 'react'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { StatTile } from '@/components/ui/StatTile'
import { cx } from '@/lib/cx'
import { deviceOf, linkName, nameOf, placeOf, type DetailKind } from './labels'
import {
  arrivals,
  cohorts,
  courseProgress,
  dailyTotals,
  firstSteps,
  lastDays,
  ownerStatsSchema,
  period,
  playersByWeek,
  RANGES,
  RETURN_WEEKS,
  shiftDay,
  thisWeek,
  totalsBy,
  totalsByDetail,
  weekdayTotals,
  withShares,
  type DetailTotal,
  type OwnerStats,
  type Period,
  type RangeDays,
  type UsageRow,
} from './ownerStats'
import styles from './OwnerStatsPage.module.css'

/** What players do, as the Stats page names each event. */
const EVENT_LABELS: readonly (readonly [string, string])[] = [
  ['app-opened', 'Opened the app'],
  ['welcome-finished', 'Finished the welcome'],
  ['chapter-started', 'Started a chapter'],
  ['chapter-finished', 'Finished a chapter'],
  ['test-finished', 'Took a test'],
  ['puzzle-solved', 'Solved a puzzle'],
  ['daily-finished', 'Finished the Daily Puzzle'],
  ['daily-shared', 'Shared a Daily Puzzle'],
  ['woodpecker-set-finished', 'Finished a Woodpecker set'],
  ['game-finished', 'Finished a game against Maia or the coach'],
  ['games-imported', 'Imported a game'],
  ['review-opened', 'Opened a game review'],
  ['coach-asked', 'Asked the coach'],
  ['playout-finished', 'Finished an endgame play-out'],
  ['sign-in-asked', 'Were asked to sign in'],
  ['sign-in-pressed', 'Pressed a sign-in button'],
  ['signed-in', 'Signed in'],
  ['account-created', 'Made an account'],
  ['sign-in-failed', 'Sign-in cancelled or failed'],
]

/** The events the daily chart can show. */
const CHART_EVENTS = [
  { value: 'app-opened', label: 'Opened' },
  { value: 'puzzle-solved', label: 'Puzzles' },
  { value: 'chapter-finished', label: 'Chapters' },
  { value: 'game-finished', label: 'Games' },
  { value: 'review-opened', label: 'Reviews' },
] as const

type ChartEvent = (typeof CHART_EVENTS)[number]['value']

/** The columns of the first-steps table, in the order `firstSteps` gives their shares. */
const FIRST_STEP_LABELS = [
  'Past the welcome',
  'Trained',
  'Pressed sign-in',
  'Back next day',
  'Back next week',
] as const

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

type Load =
  { kind: 'loading' } | { kind: 'refused' } | { kind: 'failed' } | { kind: 'ready'; stats: OwnerStats }

const number = (value: number) => value.toLocaleString()
const percent = (share: number | null) => (share === null ? '–' : `${Math.round(share * 100)}%`)
const perPlayer = (count: number, players: number) =>
  players === 0 ? '–' : (count / players).toLocaleString(undefined, { maximumFractionDigits: 1 })
const average = (total: number, days: number) =>
  (total / days).toLocaleString(undefined, { maximumFractionDigits: total / days < 10 ? 1 : 0 })
const dateOf = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })

/**
 * The owner's view of how Castle Vision is used: anonymous totals and account numbers. The server answers only the
 * owner (Cloudflare Access on the live site), so the page is reachable by its address alone.
 */
export function OwnerStatsPage() {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/owner/stats', { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 403) return setLoad({ kind: 'refused' })
        const parsed = ownerStatsSchema.safeParse(await response.json().catch(() => null))
        setLoad(response.ok && parsed.success ? { kind: 'ready', stats: parsed.data } : { kind: 'failed' })
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoad({ kind: 'failed' })
      })
    return () => controller.abort()
  }, [])

  return (
    <div className={styles.page}>
      <header>
        <h1 className={styles.title}>Castle Vision stats</h1>
        <p className={styles.lead}>
          Anonymous totals from every device that shares them, and account numbers. Days are UTC.
        </p>
      </header>
      {load.kind === 'loading' && <p className={styles.empty}>Loading…</p>}
      {load.kind === 'refused' && <p className={styles.empty}>This page is for the owner.</p>}
      {load.kind === 'failed' && (
        <p className={styles.empty}>The stats could not be loaded. Try again later.</p>
      )}
      {load.kind === 'ready' && <Stats stats={load.stats} />}
    </div>
  )
}

function Stats({ stats }: { stats: OwnerStats }) {
  const { usage, accounts, today } = stats
  const [range, setRange] = useState<RangeDays>(30)
  const [chartEvent, setChartEvent] = useState<ChartEvent>('app-opened')
  const since = shiftDay(today, -(range - 1))
  const span = range === 7 ? 'the last 7 days' : `the last ${range} days`
  const week = thisWeek(usage, today)
  const days = lastDays(today, range)
  const of = (event: string) => period(usage, event, today, range)
  const chartLabel = CHART_EVENTS.find((option) => option.value === chartEvent)?.label ?? ''

  return (
    <>
      <div className={styles.controls}>
        <SegmentedControl
          label="Show"
          value={range}
          options={RANGES.map((length) => ({ value: length, label: `${length} days` }))}
          onChange={setRange}
        />
        <p className={styles.empty}>
          Figures are for {span}; the arrows compare them with the {range} days before.
        </p>
      </div>

      <dl className={styles.tiles}>
        <StatTile label="Players this week" value={number(week.players)} />
        <StatTile label="New this week" value={number(week.newPlayers)} />
        <PeriodTile label="Opened" period={of('app-opened')} />
        <PeriodTile label="Welcomes finished" period={of('welcome-finished')} />
        <PeriodTile label="Puzzles solved" period={of('puzzle-solved')} />
        <PeriodTile label="Chapters finished" period={of('chapter-finished')} />
        <PeriodTile label="Games played" period={of('game-finished')} />
        <PeriodTile label="Games reviewed" period={of('review-opened')} />
      </dl>

      <section className={styles.card} aria-labelledby="daily-title">
        <div className={styles.cardHead}>
          <h2 id="daily-title" className={styles.cardTitle}>
            {chartLabel}, day by day
          </h2>
          <SegmentedControl
            label="Event"
            hideLabel
            value={chartEvent}
            options={CHART_EVENTS}
            onChange={setChartEvent}
          />
        </div>
        <Bars days={days} values={dailyTotals(usage, chartEvent, days)} />
      </section>

      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="weeks-title">
          <h2 id="weeks-title" className={styles.cardTitle}>
            Players by week
          </h2>
          <WeekBars weeks={playersByWeek(usage, today)} />
        </section>
        <section className={styles.card} aria-labelledby="weekday-title">
          <h2 id="weekday-title" className={styles.cardTitle}>
            Busiest days, {span}
          </h2>
          <WeekdayBars values={weekdayTotals(usage, 'app-opened', since)} />
        </section>
      </div>

      <section className={styles.card} aria-labelledby="done-title">
        <h2 id="done-title" className={styles.cardTitle}>
          What players did
        </h2>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Event</th>
                <th scope="col">{range} days</th>
                <th scope="col">Before</th>
                <th scope="col">Change</th>
                <th scope="col" title="This week's total for each player this week">
                  Per player
                </th>
              </tr>
            </thead>
            <tbody>
              {EVENT_LABELS.map(([event, label]) => {
                const figures = of(event)
                return (
                  <tr key={event}>
                    <th scope="row">{label}</th>
                    <td>{number(figures.current)}</td>
                    <td>{number(figures.previous)}</td>
                    <td>
                      <Change change={figures.change} />
                    </td>
                    <td>{perPlayer(period(usage, event, today, 7).current, week.players)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.card} aria-labelledby="courses-title">
        <h2 id="courses-title" className={styles.cardTitle}>
          Courses, {span}
        </h2>
        <CourseTable rows={usage} since={since} />
      </section>

      <div className={styles.tables}>
        <Breakdown caption="Devices" kind="device" totals={totalsBy(usage, 'app-opened', since, deviceOf)} />
        <Breakdown
          caption="Installed or in a tab"
          kind="place"
          totals={totalsBy(usage, 'app-opened', since, placeOf)}
        />
        <Breakdown
          caption="Levels chosen in the welcome"
          kind="level"
          totals={totalsByDetail(usage, 'welcome-finished', since)}
        />
        <Breakdown
          caption="Games against"
          kind="opponent"
          totals={totalsByDetail(usage, 'game-finished', since)}
        />
        <Breakdown
          caption="Games imported from"
          kind="source"
          totals={totalsByDetail(usage, 'games-imported', since)}
        />
        <Breakdown
          caption="Signed in with"
          kind="provider"
          totals={totalsByDetail(usage, 'signed-in', since)}
        />
      </div>

      <section className={styles.card} aria-labelledby="arrivals-title">
        <h2 id="arrivals-title" className={styles.cardTitle}>
          Where new players came from, {span}
        </h2>
        <p className={styles.empty}>
          Counted from links that end in ?via= and a name, such as ?via=reddit. An account counts for the
          first link its device came by.
        </p>
        <ArrivalsTable rows={usage} since={since} />
      </section>

      <section className={styles.card} aria-labelledby="steps-title">
        <h2 id="steps-title" className={styles.cardTitle}>
          First steps
        </h2>
        <p className={styles.empty}>
          Of each week’s first-time visitors, the share who got past the welcome, finished a chapter, test,
          puzzle, game or play-out, pressed a sign-in button, and came back. A dash means it is too early to
          say.
        </p>
        <FirstStepsTable rows={usage} today={today} />
      </section>

      <section className={styles.card} aria-labelledby="return-title">
        <h2 id="return-title" className={styles.cardTitle}>
          Coming back
        </h2>
        <p className={styles.empty}>
          Each week’s new players, and the share of them who came back a week, a month and three months later.
        </p>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">First week</th>
                <th scope="col">Players</th>
                {RETURN_WEEKS.map((after) => (
                  <th key={after} scope="col">
                    {after === 1 ? '1 week' : `${after} weeks`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cohorts(usage, today).map((cohort) => (
                <tr key={cohort.week}>
                  <th scope="row">{dateOf(cohort.week)}</th>
                  <td>{number(cohort.size)}</td>
                  {cohort.returned.map((share, index) => (
                    <td
                      key={RETURN_WEEKS[index]}
                      className={share === null ? undefined : styles.heat}
                      style={share === null ? undefined : ({ '--share': share } as CSSProperties)}
                    >
                      {percent(share)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.card} aria-labelledby="accounts-title">
        <h2 id="accounts-title" className={styles.cardTitle}>
          Accounts
        </h2>
        <dl className={styles.tiles}>
          <StatTile label="Accounts" value={number(accounts.accounts)} />
          <StatTile label="New this week" value={number(accounts.newThisWeek)} />
          <StatTile label="Signed in this week" value={number(accounts.signedInThisWeek)} />
          <StatTile label="Cloud saves" value={number(accounts.saves)} />
          <StatTile label="Saved this week" value={number(accounts.savesThisWeek)} />
          {Object.entries(accounts.byMethod).map(([method, count]) => (
            <StatTile key={method} label={`With ${nameOf('provider', method)}`} value={number(count)} />
          ))}
        </dl>
      </section>
    </>
  )
}

function PeriodTile({ label, period: figures }: { label: string; period: Period }) {
  return (
    <StatTile
      label={label}
      value={
        <>
          {number(figures.current)} <Change change={figures.change} small />
        </>
      }
    />
  )
}

/** A change against the period before: up, down or level, or nothing to compare with. */
function Change({ change, small = false }: { change: number | null; small?: boolean }) {
  if (change === null) return <span className={cx(styles.change, small && styles.small)}>–</span>
  const rounded = Math.round(change * 100)
  const sign = rounded > 0 ? '▲' : rounded < 0 ? '▼' : ''
  return (
    <span
      className={cx(
        styles.change,
        small && styles.small,
        rounded > 0 && styles.up,
        rounded < 0 && styles.down,
      )}
    >
      {sign} {Math.abs(rounded)}%
    </span>
  )
}

function FirstStepsTable({ rows, today }: { rows: readonly UsageRow[]; today: string }) {
  const weeks = firstSteps(rows, today)
  if (weeks.length === 0) return <p className={styles.empty}>No first-time visitors yet.</p>
  return (
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">First week</th>
            <th scope="col">Visitors</th>
            {FIRST_STEP_LABELS.map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map(({ week, visited, shares }) => (
            <tr key={week ?? 'all'}>
              <th scope="row">{week === null ? 'All' : dateOf(week)}</th>
              <td>{number(visited)}</td>
              {shares.map((share, index) => (
                <td
                  key={FIRST_STEP_LABELS[index]}
                  className={share === null ? undefined : styles.heat}
                  style={share === null ? undefined : ({ '--share': share } as CSSProperties)}
                >
                  {percent(share)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ArrivalsTable({ rows, since }: { rows: readonly UsageRow[]; since: string }) {
  const sources = arrivals(rows, since)
  if (sources.length === 0) return <p className={styles.empty}>No first-time visitors yet.</p>
  return (
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Link</th>
            <th scope="col">Visitors</th>
            <th scope="col">Accounts</th>
            <th scope="col" title="Accounts made for every first-time visitor">
              Made an account
            </th>
          </tr>
        </thead>
        <tbody>
          {sources.map(({ source, visitors, accounts }) => (
            <tr key={source ?? 'others'}>
              <th scope="row">{source === null ? 'No link of ours' : linkName(source)}</th>
              <td>{number(visitors)}</td>
              <td>{number(accounts)}</td>
              <td>{visitors === 0 ? '–' : percent(Math.min(1, accounts / visitors))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CourseTable({ rows, since }: { rows: readonly UsageRow[]; since: string }) {
  const courses = courseProgress(rows, since)
  if (courses.length === 0) return <p className={styles.empty}>No chapters yet.</p>
  return (
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Course</th>
            <th scope="col">Chapters started</th>
            <th scope="col">Finished</th>
            <th scope="col" title="Chapters finished for every chapter started">
              Finish rate
            </th>
            <th scope="col">Tests</th>
          </tr>
        </thead>
        <tbody>
          {courses.map((course) => (
            <tr key={course.course}>
              <th scope="row">{nameOf('course', course.course)}</th>
              <td>{number(course.started)}</td>
              <td>{number(course.finished)}</td>
              <td>{course.started === 0 ? '–' : percent(Math.min(1, course.finished / course.started))}</td>
              <td>{number(course.tests)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Breakdown({
  caption,
  kind,
  totals,
}: {
  caption: string
  kind: DetailKind
  totals: readonly DetailTotal[]
}) {
  return (
    <table className={styles.table}>
      <caption>{caption}</caption>
      <tbody>
        {totals.length === 0 ? (
          <tr>
            <td className={styles.none}>None yet</td>
          </tr>
        ) : (
          withShares(totals).map(({ detail, count, share }) => (
            <tr key={detail}>
              <th scope="row">
                <span className={styles.shareName}>{nameOf(kind, detail)}</span>
                <span
                  className={styles.shareBar}
                  style={{ inlineSize: `${share * 100}%` }}
                  aria-hidden="true"
                />
              </th>
              <td>{number(count)}</td>
              <td className={styles.muted}>{percent(share)}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  )
}

/** A bar per day; the figures are in the bars' titles and the summary below for screen readers. */
function Bars({ days, values }: { days: readonly string[]; values: readonly number[] }) {
  const highest = Math.max(1, ...values)
  const total = values.reduce((sum, value) => sum + value, 0)
  const busiest = values.indexOf(Math.max(...values))
  return (
    <figure className={styles.chart}>
      <div className={styles.bars} aria-hidden="true">
        {days.map((day, index) => (
          <span
            key={day}
            className={styles.bar}
            style={{ blockSize: `${((values[index] ?? 0) / highest) * 100}%` }}
            title={`${dateOf(day)}: ${number(values[index] ?? 0)}`}
          />
        ))}
      </div>
      <div className={styles.axis} aria-hidden="true">
        <span>{dateOf(days[0] ?? '')}</span>
        <span>{dateOf(days.at(-1) ?? '')}</span>
      </div>
      <figcaption className={styles.empty}>
        {number(total)} in all, about {average(total, days.length)} a day
        {total > 0 && busiest >= 0
          ? `; the busiest day ${dateOf(days[busiest] ?? '')}, with ${number(values[busiest] ?? 0)}`
          : ''}
        .
      </figcaption>
    </figure>
  )
}

/** Each week's players, the newcomers darker at the foot of the bar. */
function WeekBars({ weeks }: { weeks: readonly { week: string; players: number; newcomers: number }[] }) {
  const highest = Math.max(1, ...weeks.map((week) => week.players))
  const latest = weeks.at(-1)
  return (
    <figure className={styles.chart}>
      <div className={styles.bars} aria-hidden="true">
        {weeks.map(({ week, players, newcomers }) => (
          <span
            key={week}
            className={styles.stack}
            style={{ blockSize: `${(players / highest) * 100}%` }}
            title={`Week of ${dateOf(week)}: ${number(players)} players, ${number(newcomers)} new`}
          >
            <span
              className={styles.newcomers}
              style={{ blockSize: players === 0 ? 0 : `${(newcomers / players) * 100}%` }}
            />
          </span>
        ))}
      </div>
      <div className={styles.axis} aria-hidden="true">
        <span>{dateOf(weeks[0]?.week ?? '')}</span>
        <span>This week</span>
      </div>
      <figcaption className={styles.empty}>
        <span className={styles.key} data-key="new" /> new <span className={styles.key} data-key="back" />{' '}
        back again. This week so far: {number(latest?.players ?? 0)} players, {number(latest?.newcomers ?? 0)}{' '}
        new.
      </figcaption>
    </figure>
  )
}

function WeekdayBars({ values }: { values: readonly number[] }) {
  const highest = Math.max(1, ...values)
  return (
    <figure className={styles.chart}>
      <div className={styles.bars} aria-hidden="true">
        {values.map((value, index) => (
          <span
            key={WEEKDAYS[index]}
            className={styles.bar}
            style={{ blockSize: `${(value / highest) * 100}%` }}
            title={`${WEEKDAYS[index]}: ${number(value)}`}
          />
        ))}
      </div>
      <div className={cx(styles.axis, styles.weekdays)} aria-hidden="true">
        {WEEKDAYS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <figcaption className="visually-hidden">
        Times opened per weekday:{' '}
        {WEEKDAYS.map((day, index) => `${day} ${number(values[index] ?? 0)}`).join(', ')}.
      </figcaption>
    </figure>
  )
}
