import { useId } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import type { Level } from '@/features/profiles/level'
import { RATING_SITE_NAMES, RATING_SITE_OPTIONS } from '../onlineRating'
import { useRatingLookup } from '../useRatingLookup'
import styles from './RatingLookup.module.css'

/** "Read it from Lichess or Chess.com": the public rating of a username becomes the level. */
export function RatingLookup({ onFound }: { onFound: (level: Level) => void }) {
  const { site, chooseSite, username, type, read, reading, result } = useRatingLookup(onFound)
  const inputId = useId()

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault()
        void read()
      }}
    >
      <span className={styles.label}>Or read it from your account</span>
      <SegmentedControl
        label="Site"
        hideLabel
        value={site}
        options={RATING_SITE_OPTIONS}
        onChange={chooseSite}
      />
      <div className={styles.row}>
        <label htmlFor={inputId} className="visually-hidden">
          {RATING_SITE_NAMES[site]} username
        </label>
        <input
          id={inputId}
          className={styles.input}
          value={username}
          placeholder={`${RATING_SITE_NAMES[site]} username`}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => type(event.target.value)}
        />
        <Button type="submit" disabled={!username.trim() || reading}>
          <Download size={16} aria-hidden="true" />
          {reading ? 'Reading…' : 'Get my rating'}
        </Button>
      </div>
      <p className={result?.failed ? styles.error : styles.hint} role="status">
        {result?.text ??
          'Your public rapid rating, or blitz if you have no rapid games. Nothing else is read.'}
      </p>
    </form>
  )
}
