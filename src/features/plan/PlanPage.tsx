import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { CoachCard } from '@/features/coach/CoachCard'
import { COACH } from '@/features/coach/persona'
import { useCommentary } from '@/features/coach/useCommentary'
import { settingsStore } from '@/features/coordinates/persistence'
import { PracticeDetails } from '@/features/exercises/PracticeDetails'
import { PracticePicker } from '@/features/exercises/PracticePicker'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { startOfDay } from '@/lib/time'
import { InsightsPanel } from './InsightsPanel'
import { planSettingsStore } from './persistence'
import { DAILY_MINUTES } from './plan'
import { SessionBoard, WarmupBoard } from './SessionBoard'
import { sessionPath } from './paths'
import { usePlan } from './usePlan'
import { useTodayRows } from './useTodayRows'
import styles from './PlanPage.module.css'

const MINUTE_OPTIONS = DAILY_MINUTES.map((minutes) => ({ value: minutes, label: String(minutes) }))

/** `/plan?session=`: today's sessions, what the chosen one starts with, and the coach's word on the plan. */
export function PlanPage() {
  const now = useWallClock()
  const [params] = useSearchParams()
  const [settings, setSettings] = usePersistentState(planSettingsStore)
  const { insights, plan, facts, today, starts } = usePlan(settings, now)
  // One report a day: asking again the same day rewrites it.
  const commentary = useCommentary(`week:${startOfDay(now)}`, facts)
  const [insightsOpen, setInsightsOpen] = useState(false)

  const { rows, warmup } = useTodayRows(plan, today, now)
  const asked = params.get('session')
  const row = rows.find(({ id }) => id === asked) ?? rows.find(({ status }) => status !== 'done') ?? rows[0]
  if (!row) return null
  // None for the warm-up, which every plan starts with.
  const session = plan.find(({ kind }) => kind === row.id)
  const { detail, reason, to } = session ?? { ...warmup, to: '/coordinates' }

  return (
    <BoardLayout
      label="Session board"
      order={['left', 'board', 'right']}
      phone="picture"
      fill
      left={{
        label: 'Plan',
        content: (
          <PracticePicker
            title="Training Plan"
            itemsLabel="Today"
            items={rows.map(({ id, title, status, minutes }) => ({
              id,
              title,
              status,
              to: sessionPath(id),
              note: `${minutes} min`,
            }))}
            currentId={row.id}
          >
            <SegmentedControl
              label="Minutes today"
              hideLabel
              quiet
              value={settings.minutes}
              options={MINUTE_OPTIONS}
              onChange={(minutes) => setSettings({ ...settings, minutes })}
            />
          </PracticePicker>
        ),
      }}
      right={{
        label: 'Session',
        content: (
          <>
            {insightsOpen ? (
              <InsightsPanel insights={insights} onClose={() => setInsightsOpen(false)} />
            ) : (
              <>
                <PracticeDetails
                  part={row.minutes === 1 ? '1 minute' : `${row.minutes} minutes`}
                  title={row.title}
                  summary={detail}
                  note={reason}
                />
                <CoachCard title={`${COACH.name}’s report`} commentary={commentary} />
                {insights.gamesAnalysed > 0 ? (
                  <button type="button" className={styles.insights} onClick={() => setInsightsOpen(true)}>
                    What your games say
                  </button>
                ) : (
                  <Link to="/games" className={styles.insights}>
                    Import your games
                  </Link>
                )}
              </>
            )}
            <ActionBar label="Session">
              <ButtonLink
                to={to}
                variant="primary"
                // The warm-up opens the coordinates trainer already set up for it.
                onClick={
                  session
                    ? undefined
                    : () => settingsStore.set((current) => ({ ...current, ...warmup.settings }))
                }
              >
                Start
              </ButtonLink>
            </ActionBar>
          </>
        ),
      }}
    >
      {session ? <SessionBoard session={session} starts={starts} /> : <WarmupBoard warmup={warmup} />}
    </BoardLayout>
  )
}
