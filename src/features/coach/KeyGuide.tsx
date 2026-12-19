import { useState, type ReactNode } from 'react'
import { Check, ExternalLink, FlaskConical, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { usePersistentState } from '@/hooks/usePersistentState'
import {
  COACH_MODELS,
  coachSettingsStore,
  PROVIDER_NAMES,
  type CoachProvider,
  type CoachSettings,
  type WriterChoice,
} from './persistence'
import { COACH } from './persona'
import { createWriter } from './writers'
import styles from './KeyGuide.module.css'

interface ProviderGuide {
  /** What the tab says. */
  tab: string
  url: string
  steps: readonly ReactNode[]
  cost: string
  placeholder: string
}

const link = (url: string, text: string) => (
  <a href={url} target="_blank" rel="noreferrer">
    {text}
    <ExternalLink size={12} aria-hidden="true" />
  </a>
)

const GEMINI_KEYS = 'https://aistudio.google.com/apikey'
const CLAUDE_KEYS = 'https://console.anthropic.com/settings/keys'

/** How to get a key from each provider, Gemini first: it is free to start. */
const GUIDES: Readonly<Record<CoachProvider, ProviderGuide>> = {
  gemini: {
    tab: 'Gemini · free to start',
    url: GEMINI_KEYS,
    steps: [
      <>Open {link(GEMINI_KEYS, 'Google AI Studio’s API keys page')} and sign in with a Google account.</>,
      <>Choose “Create API key”. AI Studio sets up a project for it if you have none.</>,
      <>Copy the key (it starts with “AIza”) and paste it below.</>,
    ],
    cost:
      'Free to start: Google gives a daily allowance on its Flash models. On that free tier, Google’s terms let ' +
      'it use what you send to improve its products; turn on billing in AI Studio if you would rather it did not.',
    placeholder: 'AIza…',
  },
  claude: {
    tab: 'Claude',
    url: CLAUDE_KEYS,
    steps: [
      <>Open {link(CLAUDE_KEYS, 'the Anthropic Console')} and create an account.</>,
      <>Add credit under Billing: Claude is pay as you go.</>,
      <>Under API keys, choose “Create key”, copy it (it starts with “sk-ant-”) and paste it below.</>,
    ],
    cost: 'Pay as you go, billed by Anthropic: about 5 cents a game review with Opus, well under a cent with Haiku.',
    placeholder: 'sk-ant-…',
  },
}

const PROVIDER_OPTIONS = (['gemini', 'claude'] as const).map((value) => ({ value, label: GUIDES[value].tab }))
const MODEL_OPTIONS = COACH_MODELS.map(({ id, label }) => ({
  value: id,
  label: label.replace('Claude ', ''),
}))

type TestState =
  { phase: 'idle' } | { phase: 'testing' } | { phase: 'ok' } | { phase: 'error'; message: string }

/** The writer for one provider's saved key, whichever provider is chosen. */
const choiceFor = (settings: CoachSettings, provider: CoachProvider): WriterChoice =>
  provider === 'claude'
    ? { provider, apiKey: settings.keys.claude, model: settings.model }
    : { provider, apiKey: settings.keys.gemini }

/**
 * How to bring an AI key for the coach's written commentary, and where to keep it: the welcome's
 * optional step and the Coach section of Preferences (docs/plans/community-and-coach.md, Part 2).
 * Keys stay in this browser, for this profile, and go only to their provider.
 */
export function KeyGuide() {
  const [settings, setSettings] = usePersistentState(coachSettingsStore)
  const [draft, setDraft] = useState('')
  const [test, setTest] = useState<TestState>({ phase: 'idle' })
  const provider = settings.provider
  const guide = GUIDES[provider]
  const saved = settings.keys[provider]
  const name = PROVIDER_NAMES[provider]

  const choose = (next: CoachProvider) => {
    setSettings({ ...settings, provider: next })
    setDraft('')
    setTest({ phase: 'idle' })
  }
  const saveKey = (key: string) => {
    setSettings({ ...settings, keys: { ...settings.keys, [provider]: key } })
    setTest({ phase: 'idle' })
  }
  const runTest = async () => {
    setTest({ phase: 'testing' })
    try {
      const writer = await createWriter(choiceFor(settings, provider))
      await writer.draft({
        system: 'You check that an API key works.',
        content: 'Reply with the one word: ready.',
      })
      setTest({ phase: 'ok' })
    } catch (error) {
      setTest({ phase: 'error', message: error instanceof Error ? error.message : String(error) })
    }
  }

  return (
    <div className={styles.guide}>
      <p className={styles.intro}>
        With a key, {COACH.name} writes your game reviews and explanations in his own words. Without one he
        still comments on every move with his built-in notes.
      </p>

      <SegmentedControl
        label="Which AI writes"
        hideLabel
        value={provider}
        options={PROVIDER_OPTIONS}
        onChange={choose}
      />

      {saved ? (
        <div className={styles.row}>
          <span className={styles.saved}>
            <Check size={14} aria-hidden="true" />
            {name} key saved (ending {saved.slice(-4)})
          </span>
          <Button onClick={() => void runTest()} disabled={test.phase === 'testing'}>
            <FlaskConical size={16} aria-hidden="true" />
            {test.phase === 'testing' ? 'Testing…' : 'Test key'}
          </Button>
          <Button onClick={() => saveKey('')}>
            <Trash2 size={16} aria-hidden="true" />
            Remove
          </Button>
        </div>
      ) : (
        <>
          <ol className={styles.steps}>
            {guide.steps.map((step, index) => (
              // oxlint-disable-next-line react/no-array-index-key -- fixed steps, in order
              <li key={index}>{step}</li>
            ))}
          </ol>
          <form
            className={styles.row}
            onSubmit={(event) => {
              event.preventDefault()
              const key = draft.trim()
              if (!key) return
              saveKey(key)
              setDraft('')
            }}
          >
            <input
              className={styles.input}
              type="password"
              value={draft}
              placeholder={guide.placeholder}
              autoComplete="off"
              spellCheck={false}
              aria-label={`${name} API key`}
              onChange={(event) => setDraft(event.target.value)}
            />
            <Button type="submit" variant="primary" disabled={!draft.trim()}>
              Save key
            </Button>
          </form>
        </>
      )}

      {test.phase === 'ok' && (
        <p className={styles.ok} role="status">
          <Check size={14} aria-hidden="true" /> Your {name} key works.
        </p>
      )}
      {test.phase === 'error' && (
        <p className={styles.error} role="alert">
          <X size={14} aria-hidden="true" /> {test.message}
        </p>
      )}

      {provider === 'claude' && (
        <div className={styles.model}>
          <SegmentedControl
            label="Claude model"
            value={settings.model}
            options={MODEL_OPTIONS}
            onChange={(value) => setSettings({ ...settings, model: value })}
          />
        </div>
      )}

      <p className={styles.note}>{guide.cost}</p>
      <p className={styles.note}>
        Your key stays in this browser, for this profile, and is sent only to{' '}
        {provider === 'gemini' ? 'Google' : 'Anthropic'}. Remove it here at any time.
      </p>
    </div>
  )
}
