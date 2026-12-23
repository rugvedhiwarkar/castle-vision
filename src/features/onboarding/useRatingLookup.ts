import { useEffect, useRef, useState } from 'react'
import { gamesSettingsStore } from '@/features/games/store'
import { useLichessAuth } from '@/features/lichess/useLichessAuth'
import { levelFromRating, type Level } from '@/features/profiles/level'
import { usePersistentState } from '@/hooks/usePersistentState'
import {
  fetchOnlineRating,
  RATING_SITE_NAMES,
  RatingLookupError,
  type OnlineRating,
  type RatingSite,
} from './onlineRating'

type Lookup =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'found'; rating: OnlineRating }
  | { state: 'error'; message: string }

const describe = ({ site, speed, rating, provisional }: OnlineRating): string =>
  `${RATING_SITE_NAMES[site]} ${speed} rating: ${rating}${provisional ? ' (provisional: only a few games so far)' : ''}.`

/** The level read from the public rating of a username on Lichess or Chess.com. */
export function useRatingLookup(onFound: (level: Level) => void) {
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

  useEffect(() => () => running.current?.abort(), [])

  const read = async () => {
    running.current?.abort()
    const controller = new AbortController()
    running.current = controller
    setLookup({ state: 'loading' })
    try {
      const rating = await fetchOnlineRating(site, usernames[site].trim(), { signal: controller.signal })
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

  return {
    site,
    chooseSite: (value: RatingSite) => {
      setSite(value)
      setLookup({ state: 'idle' })
    },
    username: usernames[site],
    type: (name: string) => setUsernames((current) => ({ ...current, [site]: name })),
    /** Keeps the name for importing games, without reading its rating. */
    keepUsername: () => {
      const name = usernames[site].trim()
      setSettings((current) =>
        site === 'lichess' ? { ...current, lichessUsername: name } : { ...current, chessComUsername: name },
      )
    },
    read,
    reading: lookup.state === 'loading',
    result:
      lookup.state === 'found'
        ? { failed: false, text: describe(lookup.rating) }
        : lookup.state === 'error'
          ? { failed: true, text: lookup.message }
          : null,
  }
}
