import { use, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { FocusBarSlot, useCompactShell } from './focusBarSlot'
import styles from './FocusBar.module.css'

interface FocusBarProps {
  back: { label: string } & ({ to: string } | { onClick: () => void })
  title: string
  /** How far along the player is, e.g. "3/14". */
  progress?: ReactNode
  /** Icon buttons at the bar's far end. */
  tools?: ReactNode
}

/**
 * The slim bar of a training screen on a phone: back, the title and the progress. While one is shown the shell hides
 * its top bar and tab bar, so the board and the coach get the whole screen. It holds the page's heading, so a page
 * leaves out its own while `useCompactShell()` is true. On wide screens it renders nothing.
 */
export function FocusBar({ back, title, progress, tools }: FocusBarProps) {
  const slot = use(FocusBarSlot)
  const compact = useCompactShell()
  if (!slot || !compact) return null
  const arrow = <ArrowLeft size={22} aria-hidden="true" />
  return createPortal(
    <header className={styles.bar} data-focus-bar="">
      {'to' in back ? (
        <Link to={back.to} className={styles.back} aria-label={`Back to ${back.label}`}>
          {arrow}
        </Link>
      ) : (
        <button
          type="button"
          className={styles.back}
          aria-label={`Back to ${back.label}`}
          onClick={back.onClick}
        >
          {arrow}
        </button>
      )}
      <h1 className={styles.title}>{title}</h1>
      <div className={styles.end}>
        {progress && <span className={styles.progress}>{progress}</span>}
        {tools}
      </div>
    </header>,
    slot,
  )
}
