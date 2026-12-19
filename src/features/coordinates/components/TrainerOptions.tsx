import { SegmentedControl, type SegmentedOption } from '@/components/ui/SegmentedControl'
import {
  DRILL_LABELS,
  DRILL_MODES,
  type DrillMode,
  type RoundLength,
  type SideChoice,
  type TargetFocus,
  type TrainerSettings,
} from '../model'
import styles from './TrainerOptions.module.css'

const DRILL_HINTS: Readonly<Record<DrillMode, string>> = {
  find: 'Read a square and click it',
  hear: 'Hear a square and click it',
  name: 'Type the name of the highlighted square',
  choice: 'Pick the highlighted square from four names',
  move: 'Read a move like Nxe8 and play it',
  write: 'See a move on the board and type its notation',
  blind: 'Answer questions about squares with no board',
}

const SIDE_OPTIONS: readonly SegmentedOption<SideChoice>[] = [
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
  { value: 'random', label: 'Random' },
]

type RoundChoice = RoundLength | 'survival'

const ROUND_OPTIONS: readonly SegmentedOption<RoundChoice>[] = [
  { value: 30, label: '30s' },
  { value: 60, label: '60s' },
  { value: 0, label: 'Untimed' },
  { value: 'survival', label: 'Survival', hint: 'Three lives, and less time for each square as you score' },
]

const FOCUS_OPTIONS: readonly SegmentedOption<TargetFocus>[] = [
  { value: 'all', label: 'All', hint: 'Every square equally often' },
  { value: 'weak', label: 'Weak', hint: 'More of the squares you miss or are slow on' },
]

interface TrainerOptionsProps {
  settings: TrainerSettings
  mode: DrillMode
  voiceReady: boolean
  disabled: boolean
  onChange: (patch: Partial<TrainerSettings>) => void
}

export function TrainerOptions({ settings, mode, voiceReady, disabled, onChange }: TrainerOptionsProps) {
  const modeOptions: readonly SegmentedOption<DrillMode>[] = DRILL_MODES.map((value) => {
    const unavailable = value === 'hear' && !voiceReady
    return {
      value,
      label: DRILL_LABELS[value],
      disabled: unavailable,
      hint: unavailable ? 'This browser has no speech voice' : DRILL_HINTS[value],
    }
  })

  return (
    <fieldset className={styles.panel} disabled={disabled} aria-label="Options">
      <div className={styles.drills}>
        <SegmentedControl
          label="Drill"
          value={mode}
          options={modeOptions}
          disabled={disabled}
          onChange={(next) => onChange({ mode: next })}
        />
      </div>
      <SegmentedControl
        label="Squares"
        value={settings.focus}
        options={FOCUS_OPTIONS}
        disabled={disabled}
        onChange={(focus) => onChange({ focus })}
      />
      <SegmentedControl
        label="Play as"
        value={settings.side}
        options={SIDE_OPTIONS}
        disabled={disabled}
        onChange={(side) => onChange({ side })}
      />
      <SegmentedControl
        label="Round"
        value={settings.survival ? 'survival' : settings.length}
        options={ROUND_OPTIONS}
        disabled={disabled}
        onChange={(choice) =>
          onChange(choice === 'survival' ? { survival: true } : { survival: false, length: choice })
        }
      />
      <label className={styles.toggle}>
        <input
          type="checkbox"
          checked={settings.showCoordinates}
          onChange={(event) => onChange({ showCoordinates: event.target.checked })}
        />
        Show board coordinates
      </label>
      {voiceReady && (mode === 'name' || mode === 'choice') && (
        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={settings.speakAnswers}
            onChange={(event) => onChange({ speakAnswers: event.target.checked })}
          />
          Say the answer aloud
        </label>
      )}
    </fieldset>
  )
}
