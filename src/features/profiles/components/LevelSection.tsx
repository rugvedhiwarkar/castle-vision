import { useState } from 'react'
import { Puzzle } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { setLevel } from '@/features/onboarding/applyLevel'
import { Placement } from '@/features/onboarding/components/Placement'
import { RATING_SITE_NAMES, RATING_SITE_OPTIONS } from '@/features/onboarding/onlineRating'
import { useRatingLookup } from '@/features/onboarding/useRatingLookup'
import { LEVEL_BANDS, LEVEL_RATING, levelBand, levelSourceText, type Level, type LevelBandId } from '../level'
import { RATING_GOAL, updateProfile, type Profile } from '../model'
import { profilesStore } from '../persistence'
import { useLevelChoice } from '../useLevelChoice'
import styles from '../ProfilePage.module.css'

const BAND_OPTIONS = LEVEL_BANDS.map(({ id, shortLabel, icon }) => ({ value: id, label: shortLabel, icon }))

/** What the level stands on: where its rating came from, or the ratings its band covers. */
function levelText(level: Level): string {
  const [min, max] = levelBand(level.band).range
  return levelSourceText(level) || (max === min ? '' : max === null ? `${min}+` : `${min}–${max}`)
}

/** The level in every way it can be set: a band, a rating, six puzzles, or a username's public rating. */
export function LevelSection({ profile }: { profile: Profile }) {
  const { level } = profile
  const [placing, setPlacing] = useState(false)
  const choice = useLevelChoice(level, setLevel)

  return (
    <section className={styles.card} aria-labelledby="level-title">
      <div className={styles.header}>
        <h2 id="level-title" className={styles.cardTitle}>
          Your Level
        </h2>
        {level && (
          <span className={styles.muted} aria-live="polite">
            {levelText(level)}
          </span>
        )}
      </div>
      {placing ? (
        <Placement
          start={level?.rating}
          onDone={(found) => {
            setLevel(found)
            setPlacing(false)
          }}
          onCancel={() => setPlacing(false)}
        />
      ) : (
        <>
          <SegmentedControl<LevelBandId | ''>
            label="Your level"
            hideLabel
            raised
            value={level?.band ?? ''}
            options={BAND_OPTIONS}
            onChange={choice.chooseBand}
          />
          <div className={styles.thirds}>
            <label className={styles.field}>
              <span className={styles.label}>Rating</span>
              <input
                className={styles.input}
                inputMode="numeric"
                value={choice.typed}
                placeholder={`${LEVEL_RATING.min}–${LEVEL_RATING.max}`}
                onChange={(event) => choice.type(event.target.value)}
                onBlur={choice.saveTyped}
                onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
              />
            </label>
            <RatingGoal profile={profile} />
            <div className={styles.field}>
              <span className={styles.label} id="find-level">
                Not sure?
              </span>
              <Button className={styles.control} onClick={() => setPlacing(true)}>
                <Puzzle size={16} aria-hidden="true" />
                Find my level
              </Button>
            </div>
          </div>
          <Username onFound={setLevel} />
        </>
      )}
    </section>
  )
}

function RatingGoal({ profile }: { profile: Profile }) {
  const [goal, setGoal] = useState(profile.ratingGoal === null ? '' : String(profile.ratingGoal))
  const save = () => {
    const value = Number.parseInt(goal, 10)
    const valid = Number.isFinite(value) && value >= RATING_GOAL.min && value <= RATING_GOAL.max
    profilesStore.set((state) => updateProfile(state, profile.id, { ratingGoal: valid ? value : null }))
    if (!valid) setGoal('')
  }
  return (
    <label className={styles.field}>
      <span className={styles.label}>Rating goal</span>
      <input
        className={styles.input}
        inputMode="numeric"
        value={goal}
        placeholder={`${RATING_GOAL.min}–${RATING_GOAL.max}`}
        onChange={(event) => setGoal(event.target.value.replace(/\D/g, '').slice(0, 4))}
        onBlur={save}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      />
    </label>
  )
}

/** One name for both uses: importing games takes it as typed, and its public rating can become the level. */
function Username({ onFound }: { onFound: (level: Level) => void }) {
  const { site, chooseSite, username, type, keepUsername, read, reading, result } = useRatingLookup(onFound)
  return (
    <form
      className={styles.field}
      onSubmit={(event) => {
        event.preventDefault()
        keepUsername()
        void read()
      }}
    >
      <label className={styles.label} htmlFor="chess-username">
        Chess username
      </label>
      <div className={styles.username}>
        <input
          id="chess-username"
          className={styles.input}
          value={username}
          placeholder={`Your name on ${RATING_SITE_NAMES[site]}`}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => type(event.target.value)}
          onBlur={keepUsername}
        />
        <Button type="submit" className={styles.control} disabled={!username.trim() || reading}>
          {reading ? 'Reading…' : 'Get rating'}
        </Button>
        <SegmentedControl
          label="Site"
          hideLabel
          quiet
          value={site}
          options={RATING_SITE_OPTIONS}
          onChange={chooseSite}
        />
      </div>
      {result && (
        <p className={result.failed ? styles.error : styles.hint} role="status">
          {result.text}
        </p>
      )}
    </form>
  )
}
