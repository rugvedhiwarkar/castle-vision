import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button } from './Button'
import styles from './Nudge.module.css'

interface NudgeProps {
  /** Names the card's heading, for the section's label. */
  id: string
  icon: LucideIcon
  title: string
  lead: string
  /** The one thing the card asks for: a link or a button. */
  action: ReactNode
  /** Absent when the card must stay. */
  onDismiss?: () => void
}

/** A card above Home's training suggesting one thing the player has not done yet, with a way to say "not now". */
export function Nudge({ id, icon: Icon, title, lead, action, onDismiss }: NudgeProps) {
  return (
    <section className={styles.card} aria-labelledby={id}>
      <Icon size={28} className={styles.icon} aria-hidden="true" />
      <div className={styles.text}>
        <h2 id={id} className={styles.title}>
          {title}
        </h2>
        <p className={styles.lead}>{lead}</p>
      </div>
      {action}
      {onDismiss && (
        <Button onClick={onDismiss} aria-label="Not now" title="Not now" className={styles.close}>
          <X size={16} aria-hidden="true" />
        </Button>
      )}
    </section>
  )
}
