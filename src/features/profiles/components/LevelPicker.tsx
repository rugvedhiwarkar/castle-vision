import { ChoiceGrid } from '@/components/ui/ChoiceGrid'
import {
  bandRatingText,
  LEVEL_BANDS,
  LEVEL_RATING,
  levelBand,
  levelSourceText,
  type Level,
  type LevelBandId,
} from '../level'
import { useLevelChoice } from '../useLevelChoice'
import styles from './LevelPicker.module.css'

const BAND_OPTIONS = LEVEL_BANDS.map(({ id, label }) => ({ value: id, label }))

interface LevelPickerProps {
  value: Level | null
  onChange: (level: Level) => void
  /** The page's own heading already says what is asked. */
  hideLabel?: boolean
}

/** The level as a band to recognise yourself in, or a rating for those who know theirs. */
export function LevelPicker({ value, onChange, hideLabel = false }: LevelPickerProps) {
  const band = value ? levelBand(value.band) : null
  const { typed, type, saveTyped, chooseBand } = useLevelChoice(value, onChange)

  return (
    <div className={styles.root}>
      {!hideLabel && (
        <span className={styles.label} aria-hidden="true">
          Your level
        </span>
      )}
      <ChoiceGrid<LevelBandId | ''>
        label="Your level"
        hideLabel
        value={value?.band ?? ''}
        options={BAND_OPTIONS}
        onChange={chooseBand}
        renderPreview={(id) => <BandIcon id={id} />}
        compact
      />
      <p className={styles.hint} aria-live="polite">
        {band && value
          ? [[band.description, bandRatingText(band)].filter(Boolean).join(', '), levelSourceText(value)]
              .filter(Boolean)
              .join(' · ')
          : 'Not set yet. Pick the one that sounds most like you.'}
      </p>
      <label className={styles.rating}>
        <span className={styles.ratingLabel}>Or type your rating</span>
        <input
          className={styles.input}
          inputMode="numeric"
          value={typed}
          placeholder="For example 1100"
          onChange={(event) => type(event.target.value)}
          onBlur={saveTyped}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        />
        <span className={styles.hint}>
          From Lichess, Chess.com or your federation ({LEVEL_RATING.min}–{LEVEL_RATING.max}).
        </span>
      </label>
    </div>
  )
}

function BandIcon({ id }: { id: LevelBandId | '' }) {
  if (id === '') return null
  const { icon: Icon } = levelBand(id)
  return <Icon size={22} strokeWidth={1.75} className={styles.icon} />
}
