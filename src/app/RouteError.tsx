import { useEffect, useState } from 'react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { Button } from '@/components/ui/Button'
import { canRecover, isFailedImport, recoverFromFailedImport, reloadFresh } from './staleBuild'
import styles from './RouteError.module.css'

function describe(error: unknown): { title: string; detail: string } {
  if (isRouteErrorResponse(error)) {
    return error.status === 404
      ? { title: 'Page not found', detail: 'This page does not exist.' }
      : { title: `Error ${error.status}`, detail: error.statusText }
  }
  return { title: 'Something went wrong', detail: error instanceof Error ? error.message : String(error) }
}

/** Route-level error element: contains failures to the current page and offers a way back. */
export function RouteError() {
  const error = useRouteError()
  if (isFailedImport(error)) return <FailedImport />
  const { title, detail } = describe(error)

  return (
    <div role="alert" className={styles.panel}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.detail}>{detail}</p>
      <Link to="/" className={styles.link}>
        Back to training
      </Link>
    </div>
  )
}

/** A page whose code did not load: the app reloads itself on the newest version, and asks only if that did not help. */
function FailedImport() {
  const [recovering] = useState(() => canRecover(Date.now()))
  useEffect(() => {
    if (recovering) recoverFromFailedImport(Date.now())
  }, [recovering])

  if (recovering)
    return (
      <p role="status" className={styles.panel}>
        Updating Castle Vision…
      </p>
    )
  return (
    <div role="alert" className={styles.panel}>
      <h1 className={styles.title}>This page did not load</h1>
      <p className={styles.detail}>Check your connection, then reload. Your progress is safe.</p>
      <Button variant="primary" onClick={() => void reloadFresh()}>
        Reload
      </Button>
    </div>
  )
}
