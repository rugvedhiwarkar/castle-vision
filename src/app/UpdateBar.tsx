import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { applyUpdate, usePwa } from './pwa'
import styles from './UpdateBar.module.css'

/** Offers a downloaded new version; it never reloads the page on its own. */
export function UpdateBar() {
  const { updateReady } = usePwa()
  if (!updateReady) return null
  return (
    <div className={styles.bar} role="status">
      <span>A new version of Castle Vision is ready.</span>
      <Button variant="primary" onClick={applyUpdate}>
        <RefreshCw size={16} aria-hidden="true" />
        Reload
      </Button>
    </div>
  )
}
