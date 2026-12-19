import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { gamesSettingsStore } from '@/features/games/store'
import { useLichessAuth } from '@/features/lichess/useLichessAuth'
import { levelFromRating, type Level } from '@/features/profiles/level'
import { usePersistentState } from '@/hooks/usePersistentState'
import {
  fetchOnlineRating,
  RATING_SITE_NAMES,
  RATING_SITES,
  RatingLookupError,
  type OnlineRating,
  type RatingSite,
} from '../onlineRating'
import styles from './RatingLookup.module.css'

const SITE_OPTIONS = RATING_SITES.map((value) => ({ value, label: RATING_SITE_NAMES[value] }))

type Lookup =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'found'; rating: OnlineRating }
  | { state: 'error'; message: string }

const describe = ({ site, speed, rating, provisional }: OnlineRating): string =>
  `${RATING_SITE_NAMES[site]} ${speed} rating: ${rating}${provisional ? ' (provisional: only a few games so far)' : ''}.`

/** "Read it from Lichess or Chess.com": the public rating of a username becomes the level. */
export function RatingLookup({ onFound }: { onFound: (level: Level) => void }) {
  const [settings, setSettings] = usePersistentState(gamesSettingsStore)
  const lichess = useLichessAuth()
  const [usernames, setUsernames] = useState<Record<RatingSite, string>>(() => ({
    lichess: lichess.auth?.username ?? settings.lichessUsername,
    chesscom: settings.chessComUsername,
  }))
  const [site, setSite] = useState<RatingSite>(() =>
    !usernames.lichess && usernames.chesscom ? 'chesscom' : 'lichess',
  )
  const [lookup, setLookup] = useState<Lookup>({ state: 'idle' })
  const running = useRef<AbortController | null>(null)
  const inputId = useId()

  useEffect(() => () => running.current?.abort(), [])

  const read = async (event: FormEvent) => {
    event.preventDefault()
    running.current?.abort()
    const controller = new AbortController()
    running.current = controller
    const username = usernames[site].trim()
    setLookup({ state: 'loading' })
    try {
      const rating = await fetchOnlineRating(site, username, { signal: controller.signal })
      setLookup({ state: 'found', rating })
      // Remembered for importing games, unless another name is already there.
      setSettings((current) =>
        site === 'lichess'
          ? { ...current, lichessUsername: current.lichessUsername || rating.username }
          : { ...current, chessComUsername: current.chessComUsername || rating.username },
      )
      onFound(levelFromRating(rating.rating, site))
    } catch (error) {
      if (controller.signal.aborted) return
      setLookup({
        state: 'error',
        message: error instanceof RatingLookupError ? error.message : 'Something went wrong. Try again.',
      })
    }
  }

  return (
    <form className={styles.form} onSubmit={(event) => void read(event)}>
      <span className={styles.label}>Or read it from your account</span>
      <SegmentedControl<RatingSite>
        label="Site"
        hideLabel
        value={site}
        options={SITE_OPTIONS}
        onChange={(value) => {
          setSite(value)
          setLookup({ state: 'idle' })
        }}
      />
      <div className={styles.row}>
        <label htmlFor={inputId} className="visually-hidden">
          {RATING_SITE_NAMES[site]} username
        </label>
        <input
          id={inputId}
          className={styles.input}
          value={usernames[site]}
          placeholder={`${RATING_SITE_NAMES[site]} username`}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setUsernames((current) => ({ ...current, [site]: event.target.value }))}
        />
        <Button type="submit" disabled={!usernames[site].trim() || lookup.state === 'loading'}>
          <Download size={16} aria-hidden="true" />
          {lookup.state === 'loading' ? 'Reading…' : 'Get my rating'}
        </Button>
      </div>
      <p className={lookup.state === 'error' ? styles.error : styles.hint} role="status">
        {lookup.state === 'found'
          ? describe(lookup.rating)
          : lookup.state === 'error'
            ? lookup.message
            : 'Your public rapid rating, or blitz if you have no rapid games. Nothing else is read.'}
      </p>
    </form>
  )
}
