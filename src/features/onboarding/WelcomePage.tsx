import { Suspense, use, useCallback, useState } from 'react'
import { RefreshCw, Repeat, Volume2, VolumeX } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { KeyGuide } from '@/features/coach/KeyGuide'
import { Logo } from '@/components/ui/Logo'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import { COACH } from '@/features/coach/persona'
import { loadVoiceManifest, type VoiceManifest } from '@/features/openings/coachVoice'
import { openingSettingsStore } from '@/features/openings/persistence'
import { useCoachVoice } from '@/features/openings/useCoachVoice'
import { planSettingsStore } from '@/features/plan/persistence'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { usePersistentState } from '@/hooks/usePersistentState'
import { usePreferences } from '@/preferences/usePreferences'
import { finishWelcome, skipWelcome } from './finish'
import {
  canGoBack,
  INTERESTS,
  startWelcome,
  stepsOf,
  WELCOME_ENTRIES,
  welcomeReducer,
  type WelcomeAction,
  type WelcomeEntry,
  type WelcomeState,
  type WelcomeStep,
} from './model'
import { Placement } from './components/Placement'
import { WelcomeSignIn } from './components/WelcomeSignIn'
import type { WelcomeReturn } from './signInReturn'
import { useWelcomeReturn } from './useWelcomeReturn'
import { PLACEMENT_LINE, WELCOME_SCRIPT } from './script'
import { GamesStep, GoalsStep, LevelStep, NameStep, StartStep } from './WelcomeSteps'
import styles from './WelcomePage.module.css'

const HEADINGS: Readonly<Record<WelcomeStep, string>> = {
  hello: 'Welcome to Castle Vision',
  name: 'Your name',
  level: 'Your level',
  goals: 'What to work on',
  games: 'Your Games',
  coach: 'Your coach’s AI',
  start: 'Your first step',
}

/** Steps whose question may be left unanswered. */
const SKIPPABLE: ReadonlySet<WelcomeStep> = new Set(['name', 'level', 'goals', 'games', 'coach'])

/** Where a new device's welcome starts: a run opened for one question (the level, from Home) offers no sign-in. */
const SIGN_IN_STEPS: ReadonlySet<WelcomeStep> = new Set(['hello', 'name'])

const entryFrom = (value: string | null): WelcomeEntry =>
  WELCOME_ENTRIES.find((entry) => entry === value) ?? 'hello'

/** The first-run welcome, outside the app's top bar (docs/plans/onboarding.md). */
export function WelcomePage() {
  const { back, notice } = useWelcomeReturn()
  return (
    <div className={styles.page}>
      {back.kind === 'none' || back.kind === 'notice' ? (
        <Suspense fallback={<p className={styles.loading}>Loading…</p>}>
          <WelcomeFlow manifestPromise={loadVoiceManifest()} notice={notice} />
        </Suspense>
      ) : (
        <WelcomeBack back={back} onSetUp={() => void navigateToSetUp()} />
      )}
    </div>
  )
}

/** The way out of a save that could not be fetched: the welcome, without the sign-in result in the address. */
function navigateToSetUp(): void {
  const url = new URL(window.location.href)
  url.searchParams.delete('account')
  url.searchParams.delete('with')
  window.location.replace(url)
}

/** Signed in from the welcome: the account's save on its way, or held up. */
function WelcomeBack({ back, onSetUp }: { back: WelcomeReturn; onSetUp: () => void }) {
  return (
    <main className={styles.card}>
      <p className={styles.brand} aria-hidden="true">
        <Logo className={styles.mark} size={28} /> castle vision
      </p>
      <h1 className={styles.heading}>Welcome back</h1>
      {back.kind === 'problem' ? (
        <>
          <p className={styles.hint} role="alert">
            Your saved progress could not be brought here just now. Check your connection and try again, or
            set up this profile now: your account saves it from then on.
          </p>
          <footer className={styles.footer}>
            <Button variant="primary" onClick={() => window.location.reload()}>
              <RefreshCw size={16} aria-hidden="true" />
              Try again
            </Button>
            <Button onClick={onSetUp}>Set up instead</Button>
          </footer>
        </>
      ) : (
        <p className={styles.hint} role="status">
          Bringing your saved progress to this device…
        </p>
      )}
    </main>
  )
}

function WelcomeFlow({
  manifestPromise,
  notice,
}: {
  manifestPromise: Promise<VoiceManifest>
  notice: string | null
}) {
  const manifest = use(manifestPromise)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const profile = activeProfile(useProfiles())
  const [state, setState] = useState<WelcomeState>(() => {
    const plan = planSettingsStore.get()
    return startWelcome(entryFrom(params.get('from')), {
      name: profile.name,
      color: profile.color,
      avatar: profile.avatar,
      level: profile.level,
      interests: plan.focus.length > 0 ? plan.focus : INTERESTS,
      minutes: plan.minutes,
    })
  })
  const { step } = state
  /** "Find my level" is running inside the level step. */
  const [placing, setPlacing] = useState(false)
  const steps = stepsOf(state)
  // Each screen is new content: its heading (keyed by step) takes focus as it appears, as on a page change.
  const focusOnMount = useCallback((element: HTMLHeadingElement | null) => element?.focus(), [])

  const act = (action: WelcomeAction) => {
    const next = welcomeReducer(state, action)
    // The answers are saved on reaching the last screen, so leaving from there loses nothing.
    if (next.step === 'start' && state.step !== 'start') finishWelcome(next)
    setState(next)
  }

  const skipSetup = () => {
    skipWelcome()
    void navigate('/', { replace: true })
  }

  return (
    <main className={styles.card}>
      <p className={styles.brand} aria-hidden="true">
        <Logo className={styles.mark} size={28} /> castle vision
      </p>

      {step !== 'hello' && (
        <div className={styles.progress}>
          <span className={styles.progressText}>
            Step {steps.indexOf(step) + 1} of {steps.length}
          </span>
          <progress className={styles.progressBar} max={steps.length} value={steps.indexOf(step) + 1} />
        </div>
      )}

      <Coach text={placing ? PLACEMENT_LINE : WELCOME_SCRIPT[step]} manifest={manifest} />

      <h1 key={step} ref={focusOnMount} tabIndex={-1} className={styles.heading}>
        {HEADINGS[step]}
      </h1>

      {notice && step === state.first && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}

      <section className={styles.body}>
        {step === 'name' && (
          <NameStep
            name={state.answers.name}
            look={state.answers}
            onChange={(patch) => act({ type: 'answer', patch })}
          />
        )}
        {step === 'level' &&
          (placing ? (
            <Placement
              start={state.answers.level?.rating}
              onDone={(level) => {
                act({ type: 'answer', patch: { level } })
                setPlacing(false)
              }}
              onCancel={() => setPlacing(false)}
            />
          ) : (
            <LevelStep
              value={state.answers.level}
              onChange={(level) => act({ type: 'answer', patch: { level } })}
              onFindLevel={() => setPlacing(true)}
            />
          ))}
        {step === 'goals' && (
          <GoalsStep
            interests={state.answers.interests}
            minutes={state.answers.minutes}
            onChange={(patch) => act({ type: 'answer', patch })}
          />
        )}
        {step === 'games' && <GamesStep />}
        {step === 'coach' && <KeyGuide />}
        {step === 'start' && <StartStep answers={state.answers} />}
      </section>

      {!placing && (
        <footer className={styles.footer}>
          {step === 'hello' ? (
            <>
              <Button variant="primary" onClick={() => act({ type: 'next' })}>
                Let&rsquo;s set up
              </Button>
              <Button onClick={skipSetup}>Skip setup</Button>
            </>
          ) : step === 'start' ? null : (
            <>
              {canGoBack(state) && <Button onClick={() => act({ type: 'back' })}>Back</Button>}
              <span className={styles.spacer} />
              {SKIPPABLE.has(step) && (
                <Button onClick={() => act({ type: 'skip' })}>
                  {step === 'games' || step === 'coach' ? 'Later' : 'Skip'}
                </Button>
              )}
              <Button variant="primary" onClick={() => act({ type: 'next' })} disabled={!answerable(state)}>
                Next
              </Button>
            </>
          )}
        </footer>
      )}

      {!placing && step === state.first && SIGN_IN_STEPS.has(step) && (
        <WelcomeSignIn profileId={profile.id} />
      )}
    </main>
  )
}

/** Next needs an answer to save; Skip is there for moving on without one. */
function answerable({ step, answers }: WelcomeState): boolean {
  if (step === 'name') return answers.name.trim().length > 0
  if (step === 'level') return answers.level !== null
  return true
}

function Coach({ text, manifest }: { text: string; manifest: VoiceManifest }) {
  const [settings, setSettings] = usePersistentState(openingSettingsStore)
  const { preferences } = usePreferences()
  const voice = useCoachVoice({
    text,
    enabled: settings.coachVoice,
    manifest,
    volume: preferences.soundVolume,
  })
  return (
    <div className={styles.coach}>
      <span className={styles.portrait} aria-hidden="true">
        <CoachPortrait speaking={voice.speaking} />
      </span>
      <div className={styles.bubble}>
        <p className={styles.coachName}>{COACH.name}</p>
        <p className={styles.coachText} aria-live="polite">
          {text}
        </p>
      </div>
      {voice.available && (
        <span className={styles.voice}>
          <Button
            onClick={voice.replay}
            disabled={!settings.coachVoice || !voice.canReplay}
            aria-label="Say it again"
            title="Say it again"
          >
            <Repeat size={16} aria-hidden="true" />
          </Button>
          <Button
            onClick={() => setSettings({ ...settings, coachVoice: !settings.coachVoice })}
            aria-pressed={settings.coachVoice}
            aria-label={settings.coachVoice ? 'Turn the voice off' : 'Turn the voice on'}
            title={settings.coachVoice ? 'Voice on' : 'Voice off'}
          >
            {settings.coachVoice ? (
              <Volume2 size={16} aria-hidden="true" />
            ) : (
              <VolumeX size={16} aria-hidden="true" />
            )}
          </Button>
        </span>
      )}
    </div>
  )
}
