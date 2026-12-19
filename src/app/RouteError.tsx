import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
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
