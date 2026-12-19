import { use } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { completeLoginOnce } from './login'
import styles from './LichessCallbackPage.module.css'

/** Where Lichess sends the player after the approval screen. */
export function LichessCallbackPage() {
  const { search } = useLocation()
  const outcome = use(completeLoginOnce(search))

  if (outcome.ok) return <Navigate to={outcome.returnTo} replace />
  return (
    <div role="alert" className={styles.panel}>
      <h1 className={styles.title}>Not connected</h1>
      <p className={styles.message}>{outcome.message}</p>
      <Link to={outcome.returnTo}>Go back</Link>
    </div>
  )
}
