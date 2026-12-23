import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { FindLevelButton } from './components/FindLevelButton'
import { RatingLookup } from './components/RatingLookup'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { ToggleChips } from '@/components/ui/ToggleChips'
import { AnalysisChoice, ImportPanel, ImportResult, PgnPanel } from '@/features/games/components/ImportPanel'
import { useGameImport } from '@/features/games/useGameImport'
import { COURSES } from '@/features/openings/courses'
import { coursePath } from '@/features/openings/paths'
import { playSettingsStore } from '@/features/play/persistence'
import { DAILY_MINUTES, type DailyMinutes } from '@/features/plan/plan'
import { Avatar } from '@/features/profiles/components/Avatar'
import { AvatarPicker } from '@/features/profiles/components/AvatarPicker'
import { LevelPicker } from '@/features/profiles/components/LevelPicker'
import { levelBand, type Level } from '@/features/profiles/level'
import { NAME_MAX_LENGTH, type ProfileLook } from '@/features/profiles/model'
import { trainerProgressStore } from '@/features/tactics/trainer/persistence'
import { usePersistentState } from '@/hooks/usePersistentState'
import { firstStep, INTEREST_LABELS, INTERESTS, type Interest, type WelcomeAnswers } from './model'
import styles from './WelcomePage.module.css'

const INTEREST_OPTIONS = INTERESTS.map((value) => ({ value, label: INTEREST_LABELS[value] }))
const MINUTE_OPTIONS = DAILY_MINUTES.map((value) => ({ value, label: `${value} min` }))

export function NameStep({
  name,
  look,
  onChange,
}: {
  name: string
  look: ProfileLook
  onChange: (patch: Partial<ProfileLook & { name: string }>) => void
}) {
  const [choosing, setChoosing] = useState(false)
  const { color, avatar } = look
  return (
    <div className={styles.fields}>
      <div className={styles.nameRow}>
        <Avatar profile={{ name: name || '?', color, avatar }} size={72} />
        <label className={styles.field}>
          <span className={styles.label}>Name</span>
          <input
            className={styles.input}
            value={name}
            maxLength={NAME_MAX_LENGTH}
            autoComplete="nickname"
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </label>
      </div>
      <Button className={styles.pictureButton} onClick={() => setChoosing(true)}>
        Choose Picture
      </Button>
      {choosing && (
        <AvatarPicker name={name} look={look} onChoose={onChange} onClose={() => setChoosing(false)} />
      )}
    </div>
  )
}

export function LevelStep({
  value,
  onChange,
  onFindLevel,
}: {
  value: Level | null
  onChange: (level: Level) => void
  onFindLevel: () => void
}) {
  return (
    <div className={styles.fields}>
      <LevelPicker value={value} onChange={onChange} hideLabel />
      <RatingLookup onFound={onChange} />
      <FindLevelButton onClick={onFindLevel} />
    </div>
  )
}

export function GoalsStep({
  interests,
  minutes,
  onChange,
}: {
  interests: readonly Interest[]
  minutes: DailyMinutes
  onChange: (patch: { interests?: readonly Interest[]; minutes?: DailyMinutes }) => void
}) {
  return (
    <div className={styles.fields}>
      <ToggleChips<Interest>
        label="I want to work on"
        options={INTEREST_OPTIONS}
        selected={interests}
        onChange={(selected) => onChange({ interests: selected })}
      />
      <SegmentedControl<DailyMinutes>
        label="Time on a typical day"
        value={minutes}
        options={MINUTE_OPTIONS}
        onChange={(value) => onChange({ minutes: value })}
      />
      <p className={styles.hint}>
        Your training plan fits into this time, and you can change it on the Plan page.
      </p>
    </div>
  )
}

export function GamesStep() {
  const gameImport = useGameImport()
  return (
    <div className={styles.fields}>
      <p className={styles.hint}>
        Your username is all it takes. Imported games stay on this device; analysing them takes a while, so it
        runs in the background once you are in the app.
      </p>
      <AnalysisChoice />
      <ImportPanel {...gameImport} />
      <PgnPanel {...gameImport} />
      {gameImport.feedback && <ImportResult feedback={gameImport.feedback} />}
    </div>
  )
}

/** What the welcome changed, and one suggested place to begin. */
export function StartStep({ answers }: { answers: WelcomeAnswers }) {
  const [play] = usePersistentState(playSettingsStore)
  const [puzzles] = usePersistentState(trainerProgressStore)
  const { level } = answers
  const next = firstStep(level, answers.interests, COURSES, (course) => coursePath(course.id))
  const facts = [
    level && `Your level: ${levelBand(level.band).label}.`,
    level && puzzles.history.length === 0 && `Your puzzles start near ${Math.round(puzzles.glicko.rating)}.`,
    level && `Maia, your opponent in Play, is set to ${play.maiaRating}.`,
    `Your daily plan fills ${answers.minutes} minutes.`,
  ].filter((fact): fact is string => typeof fact === 'string')

  return (
    <div className={styles.fields}>
      <ul className={styles.facts}>
        {facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
      <div className={styles.suggestion}>
        <p className={styles.suggestionTitle}>{next.title}</p>
        <p className={styles.hint}>{next.detail}</p>
        <ButtonLink to={next.to} variant="primary" replace>
          Start here <ArrowRight size={16} aria-hidden="true" />
        </ButtonLink>
      </div>
      <ButtonLink to="/" replace>
        Go to Home
      </ButtonLink>
    </div>
  )
}
