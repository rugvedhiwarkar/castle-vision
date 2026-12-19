import { Button } from '@/components/ui/Button'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { cx } from '@/lib/cx'
import { MAIA3_MODEL, type EngineStatus as Status } from '../engine'
import styles from './EngineStatus.module.css'

const megabytes = (bytes: number) => `${(bytes / 1_048_576).toFixed(1)} MB`

interface EngineStatusProps {
  status: Status
  onRetry?: () => void
}

/** Where Maia is: not downloaded, downloading, ready, or failed (with a retry). */
export function EngineStatus({ status, onRetry }: EngineStatusProps) {
  switch (status.phase) {
    case 'idle':
      return (
        <p className={styles.line}>
          <span className={cx(styles.dot, status.cached && styles.ok)} aria-hidden="true" />
          {status.cached === null
            ? 'Checking for Maia…'
            : status.cached
              ? 'Maia is on this device.'
              : `Maia downloads once (${megabytes(MAIA3_MODEL.bytes)}), then works offline.`}
        </p>
      )
    case 'loading': {
      const fraction = status.total > 0 ? status.loaded / status.total : 0
      const done = status.loaded >= status.total
      return (
        <div className={styles.loading} aria-live="polite">
          <p className={styles.line}>
            {done
              ? 'Starting Maia…'
              : `Downloading Maia — ${megabytes(status.loaded)} of ${megabytes(status.total)}`}
          </p>
          <ProgressBar value={done ? 1 : fraction} label="Maia download" />
        </div>
      )
    }
    case 'ready':
      return (
        <p className={styles.line}>
          <span className={cx(styles.dot, styles.ok)} aria-hidden="true" />
          Maia is ready.
        </p>
      )
    case 'error':
      return (
        <div className={styles.error} role="alert">
          <p className={styles.line}>{status.message}</p>
          {onRetry && <Button onClick={onRetry}>Try again</Button>}
        </div>
      )
  }
}
