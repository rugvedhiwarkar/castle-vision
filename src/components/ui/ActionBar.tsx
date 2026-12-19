import { useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ActionBarSlot } from './actionBarSlot'
import styles from './ActionBar.module.css'

interface ActionBarProps {
  /** Names the group of buttons for assistive technology, e.g. "Lesson controls". */
  label: string
  /** Secondary actions, on the left. */
  start?: ReactNode
  /** The main actions, on the right: Next goes last, at the bar's far end. */
  children?: ReactNode
}

/**
 * A bar of a page's actions, pinned to the bottom of the window under the page's content, so Next
 * and the buttons beside it never move with the text above them (the owner's request, 2026-11-25).
 * The shell reserves its height (`--action-bar-block`), so boards sized to the window still fit.
 */
export function ActionBar({ label, start, children }: ActionBarProps) {
  const slot = useContext(ActionBarSlot)
  const bar = (
    <div className={styles.bar} role="group" aria-label={label} data-action-bar="">
      <div className={styles.start}>{start}</div>
      <div className={styles.end}>{children}</div>
    </div>
  )
  return slot ? createPortal(bar, slot) : bar
}
