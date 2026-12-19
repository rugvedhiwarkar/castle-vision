import { LogIn } from 'lucide-react'
import { useLocation } from 'react-router'
import { Button } from '@/components/ui/Button'
import { useLichessAuth } from './useLichessAuth'
import styles from './ConnectLichess.module.css'

interface ConnectLichessProps {
  /** Why the page needs Lichess, in a sentence. */
  reason: string
}

/** Invites the player to connect a Lichess account, returning to the current page afterwards. */
export function ConnectLichess({ reason }: ConnectLichessProps) {
  const { connect, redirecting, expired } = useLichessAuth()
  const location = useLocation()

  return (
    <section className={styles.panel} aria-label="Connect Lichess">
      <h2 className={styles.title}>{expired ? 'Reconnect Lichess' : 'Connect Lichess'}</h2>
      <p className={styles.text}>{reason}</p>
      <p className={styles.text}>
        You log in on lichess.org yourself and approve read-only access. Castle Vision never sees your
        password, and the connection only allows reading public data. You can disconnect at any time.
      </p>
      <Button
        variant="primary"
        className={styles.button}
        disabled={redirecting}
        onClick={() => connect(`${location.pathname}${location.search}`)}
      >
        <LogIn size={16} aria-hidden="true" />
        {redirecting ? 'Opening Lichess…' : 'Connect Lichess'}
      </Button>
    </section>
  )
}
