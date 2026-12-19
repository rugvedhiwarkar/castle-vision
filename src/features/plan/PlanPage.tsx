import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { CoachCard } from '@/features/coach/CoachCard'
import { historyStore, settingsStore, squareBookStore } from '@/features/coordinates/persistence'
import { coordinateWarmup } from '@/features/coordinates/progress'
import { useCommentary } from '@/features/coach/useCommentary'
import { themeName } from '@/features/tactics/themeFilter'
import { themeTrainerPath } from '@/features/tactics/themeQuery'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { startOfDay } from '@/lib/time'
import type { Insights } from './insights'
import { planSettingsStore } from './persistence'
import { DAILY_MINUTES } from './plan'
import { usePlan } from './usePlan'
import styles from './PlanPage.module.css'
import { COACH } from '@/features/coach/persona'

const MINUTE_OPTIONS = DAILY_MINUTES.map((minutes) => ({ value: minutes, label: `${minutes} min` }))

const PHASE_LABELS = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' } as const

/** Today's sessions, why they were chosen, and the coach's word on it. */
export function PlanPage() {
  const now = useWallClock()
  const [settings, setSettings] = usePersistentState(planSettingsStore)
  const { insights, plan, facts } = usePlan(settings, now)
  const [coordinateRounds] = usePersistentState(historyStore)
  const [squareBook] = usePersistentState(squareBookStore)
  const warmup = coordinateWarmup(coordinateRounds, squareBook, now)
  // One report a day: asking again the same day rewrites it.
  const commentary = useCommentary(`week:${startOfDay(now)}`, facts)

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>training plan</h1>
        <p className={styles.lead}>
          Today’s sessions, built from your games and your training. The plan changes as you improve.
        </p>
      </header>

      <section className={styles.card} aria-labelledby="today-plan">
        <div className={styles.cardHeader}>
          <h2 id="today-plan" className={styles.cardTitle}>
            Today
          </h2>
          <SegmentedControl
            label="Time today"
            hideLabel
            value={settings.minutes}
            options={MINUTE_OPTIONS}
            onChange={(minutes) => setSettings({ ...settings, minutes })}
          />
        </div>
        <ol className={styles.sessions}>
          <li>
            <Link
              to="/coordinates"
              className={styles.session}
              // The link opens the trainer already set up for the warm-up.
              onClick={() => settingsStore.set((current) => ({ ...current, ...warmup.settings }))}
            >
              <span className={styles.minutes}>1′</span>
              <span className={styles.sessionText}>
                <span className={styles.sessionTitle}>Coordinates warm-up</span>
                <span className={styles.muted}>{warmup.detail}</span>
                {warmup.reason && <span className={styles.reason}>{warmup.reason}</span>}
              </span>
              <ArrowRight size={18} className={styles.go} aria-hidden="true" />
            </Link>
          </li>
          {plan.map((session) => (
            <li key={session.kind}>
              <Link to={session.to} className={styles.session}>
                <span className={styles.minutes}>{session.minutes}′</span>
                <span className={styles.sessionText}>
                  <span className={styles.sessionTitle}>{session.title}</span>
                  <span className={styles.muted}>{session.detail}</span>
                  {session.reason && <span className={styles.reason}>{session.reason}</span>}
                </span>
                <ArrowRight size={18} className={styles.go} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <CoachCard title={`${COACH.name}’s report`} commentary={commentary} />

      <InsightsCard insights={insights} />
    </div>
  )
}

function InsightsCard({ insights }: { insights: Insights }) {
  if (insights.gamesAnalysed === 0) {
    return (
      <section className={styles.card} aria-labelledby="insights-title">
        <h2 id="insights-title" className={styles.cardTitle}>
          What your games say
        </h2>
        <p className={styles.muted}>
          <Link to="/games">Import your games</Link> and, once Stockfish has analysed them, this shows where
          you lose points, the tactics you miss and how you handle the clock.
        </p>
      </section>
    )
  }
  const worst = Math.max(1, ...insights.phases.map((phase) => phase.averageLoss))
  const { timeTrouble, conversion } = insights
  return (
    <section className={styles.card} aria-labelledby="insights-title">
      <h2 id="insights-title" className={styles.cardTitle}>
        What your games say
      </h2>
      <p className={styles.muted}>From {insights.gamesAnalysed} analysed games.</p>

      <h3 className={styles.subTitle}>Winning chances lost per move</h3>
      <dl className={styles.bars}>
        {insights.phases.map((phase) => (
          <div key={phase.phase} className={styles.bar}>
            <dt>
              {PHASE_LABELS[phase.phase]}
              {phase.phase === insights.weakestPhase && <span className={styles.badge}>weakest</span>}
            </dt>
            <dd>
              <span className={styles.track}>
                <span
                  className={styles.fill}
                  style={{ inlineSize: `${(phase.averageLoss / worst) * 100}%` }}
                />
              </span>
              <span className={styles.value}>
                {phase.moves === 0 ? '—' : `${phase.averageLoss.toFixed(1)}%`}
                <span className={styles.muted}> · {phase.errors} errors</span>
              </span>
            </dd>
          </div>
        ))}
      </dl>

      {insights.missedThemes.length > 0 && (
        <>
          <h3 className={styles.subTitle}>Tactics you missed</h3>
          <ul className={styles.chips}>
            {insights.missedThemes.slice(0, 6).map(({ theme, count }) => (
              <li key={theme} className={styles.chip}>
                <Link to={themeTrainerPath({ themes: [theme], match: 'any' })}>{themeName(theme)}</Link> ×{' '}
                {count}
              </li>
            ))}
          </ul>
        </>
      )}

      <dl className={styles.facts}>
        {timeTrouble && (
          <div>
            <dt className={styles.muted}>Mistakes in time trouble</dt>
            <dd>
              {timeTrouble.inTimeTrouble} of {timeTrouble.errors}
            </dd>
          </div>
        )}
        {conversion && conversion.winningGames > 0 && (
          <div>
            <dt className={styles.muted}>Winning positions converted</dt>
            <dd>
              {conversion.won} of {conversion.winningGames}
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}
