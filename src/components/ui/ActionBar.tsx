import { useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ActionBarPlace, ActionBarSlot } from './actionBarSlot'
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
 * A page's actions, kept in one place so Next and the buttons beside it never move with the text
 * above them (the owner's request, 2026-11-25). Beside a board they sit at the foot of the side
 * panel, level with the board's bottom edge. Elsewhere, and on phones, they are a bar pinned to the
 * bottom of the window, whose height the shell reserves (`--action-bar-block`).
 */
export function ActionBar({ label, start, children }: ActionBarProps) {
  const slot = useContext(ActionBarSlot)
  const inPanel = useContext(ActionBarPlace) === 'panel'
  // The panel's foot exists from the next render; showing the buttons elsewhere first would make them jump.
  if (inPanel && !slot) return null
  const bar = (
    <div
      className={inPanel ? styles.foot : styles.bar}
      role="group"
      aria-label={label}
      data-action-bar={inPanel ? undefined : ''}
    >
      <div className={styles.start}>{start}</div>
      <div className={styles.end}>{children}</div>
    </div>
  )
  return slot ? createPortal(bar, slot) : bar
}
