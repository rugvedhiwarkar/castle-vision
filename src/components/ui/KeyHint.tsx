import type { ReactNode } from 'react'
import styles from './KeyHint.module.css'

/**
 * The key that also presses a button, shown on the button itself ("Next ⏎"). Hidden from assistive
 * technology, which reads the button's `aria-keyshortcuts` instead, and on touch screens.
 */
export function KeyHint({ children }: { children: ReactNode }) {
  return (
    <kbd className={styles.key} aria-hidden="true">
      {children}
    </kbd>
  )
}
