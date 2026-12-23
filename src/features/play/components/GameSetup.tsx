import { Bot } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { ChoiceGrid } from '@/components/ui/ChoiceGrid'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { Slider } from '@/components/ui/Slider'
import { coachSettingsStore, PROVIDER_NAMES, writerChoice } from '@/features/coach/persistence'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import { usePersistentState } from '@/hooks/usePersistentState'
import type { EngineStatus as Status } from '../engine'
import { maiaName, opponentName, type Game, type Opponent } from '../game'
import { MAIA_RATING, MAIA_STYLES, PLAYER_RATING } from '../maiaPlay'
import type { ColorChoice, PlaySettings } from '../persistence'
import { EngineStatus } from './EngineStatus'
import styles from './GameSetup.module.css'
import { COACH } from '@/features/coach/persona'

const COLOR_OPTIONS: readonly { value: ColorChoice; label: string }[] = [
  { value: 'white', label: 'White' },
  { value: 'random', label: 'Random' },
  { value: 'black', label: 'Black' },
]

const OPPONENT_OPTIONS: readonly { value: Opponent; label: string }[] = [
  { value: 'maia', label: 'Maia' },
  { value: 'coach', label: COACH.name },
]

const OPPONENT_TEXT: Record<Opponent, string> = {
  maia: 'Plays like a person at its rating, mistakes included.',
  coach: 'Plays Maia’s human-like moves and talks you through the game.',
}

/** `claude` is the stored name of the AI option, kept from when Claude was the only one. */
const COMMENTARY_OPTIONS = [
  { value: 'claude', label: 'AI' },
  { value: 'rules', label: 'Built-in' },
] as const

function OpponentPreview({ opponent }: { opponent: Opponent }) {
  return opponent === 'coach' ? (
    <CoachPortrait className={styles.portrait} />
  ) : (
    <Bot size={32} strokeWidth={1.5} className={styles.bot} />
  )
}

interface SettingsProps {
  settings: PlaySettings
  onChange: (settings: PlaySettings) => void
}

/** Left of the board: who to play, with which pieces and in what style. */
export function OpponentPanel({ settings, onChange }: SettingsProps) {
  const update = <K extends keyof PlaySettings>(key: K, value: PlaySettings[K]) =>
    onChange({ ...settings, [key]: value })
  const style = MAIA_STYLES.find((option) => option.value === settings.style)
  const [coach] = usePersistentState(coachSettingsStore)
  const writer = writerChoice(coach)
  const withCoach = settings.opponent === 'coach'
  const opponent = withCoach ? COACH.name : 'Maia'

  return (
    <div className={styles.card}>
      <div className={styles.field}>
        <ChoiceGrid
          label="Opponent"
          value={settings.opponent}
          options={OPPONENT_OPTIONS}
          onChange={(value) => update('opponent', value)}
          renderPreview={(value) => <OpponentPreview opponent={value} />}
          compact
        />
        <p className={styles.hint}>{OPPONENT_TEXT[settings.opponent]}</p>
      </div>

      {withCoach && (
        <div className={styles.field}>
          <SegmentedControl
            label="Commentary written by"
            value={settings.claudeCommentary && writer ? 'claude' : 'rules'}
            options={COMMENTARY_OPTIONS.map(({ value, label }) => ({
              value,
              label: value === 'claude' && writer ? PROVIDER_NAMES[writer.provider] : label,
              disabled: value === 'claude' && !writer,
              hint: value === 'claude' && !writer ? 'Needs an AI key' : undefined,
            }))}
            onChange={(value) => update('claudeCommentary', value === 'claude')}
          />
          <p className={styles.hint}>
            {writer ? (
              settings.claudeCommentary ? (
                `${PROVIDER_NAMES[writer.provider]} rewords the key moments.`
              ) : (
                'From Stockfish’s facts: free, offline.'
              )
            ) : (
              <>
                An AI needs your key (Gemini is free to start):{' '}
                <Link to="/preferences#coach">Preferences</Link>.
              </>
            )}
          </p>
        </div>
      )}

      <SegmentedControl
        label="Your colour"
        value={settings.color}
        options={COLOR_OPTIONS}
        onChange={(value) => update('color', value)}
      />
      <div title={style?.description}>
        <SegmentedControl
          label={`${opponent}’s style`}
          value={settings.style}
          options={MAIA_STYLES.map(({ value, label, description }) => ({
            value,
            label,
            hint: description,
          }))}
          onChange={(value) => update('style', value)}
        />
      </div>
    </div>
  )
}

interface StartPanelProps extends SettingsProps {
  onStart: () => void
  engine: Status
  onRetry: () => void
}

/** Right of the board: how strong each side is, and the button that starts the game. */
export function StartPanel({ settings, onChange, onStart, engine, onRetry }: StartPanelProps) {
  const update = <K extends keyof PlaySettings>(key: K, value: PlaySettings[K]) =>
    onChange({ ...settings, [key]: value })
  const withCoach = settings.opponent === 'coach'
  const opponent = withCoach ? COACH.name : 'Maia'

  return (
    <div className={styles.card}>
      <div className={styles.ratings}>
        <div className={styles.field} title="A human with this Lichess rating, mistakes included.">
          <span className={styles.label}>{withCoach ? 'Plays like' : 'Maia’s rating'}</span>
          <Slider
            label={withCoach ? `${COACH.name}’s playing strength` : 'Maia’s rating'}
            value={settings.maiaRating}
            {...MAIA_RATING}
            onChange={(value) => update('maiaRating', value)}
          />
        </div>
        <div
          className={styles.field}
          title={`${opponent} adapts to the strength of the player across the board.`}
        >
          <span className={styles.label}>Your rating</span>
          <Slider
            label="Your rating"
            value={settings.playerRating}
            {...PLAYER_RATING}
            onChange={(value) => update('playerRating', value)}
          />
        </div>
      </div>

      <Button variant="primary" block onClick={onStart} disabled={engine.phase === 'error'}>
        Play {withCoach ? COACH.name : maiaName(settings.maiaRating)}
      </Button>

      <EngineStatus status={engine} onRetry={onRetry} />
    </div>
  )
}

/** An unfinished game, offered above the new one that would replace it. */
export function WaitingGame({ game, onContinue }: { game: Game; onContinue: () => void }) {
  return (
    <section className={styles.card} aria-label="Unfinished game">
      <p className={styles.waiting}>
        {opponentName(game)}
        <span className={styles.hint}>move {Math.floor(game.moves.length / 2) + 1}</span>
      </p>
      <Button variant="primary" block onClick={onContinue}>
        Continue
      </Button>
      <p className={styles.hint}>Starting a new game drops this one.</p>
    </section>
  )
}
