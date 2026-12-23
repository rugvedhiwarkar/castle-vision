import type { ReactNode } from 'react'
import styles from './Fold.module.css'

interface FoldProps {
  title: string
  /** A short figure beside the title, readable while the panel is folded. */
  note?: ReactNode
  startOpen?: boolean
  /** Folds that share a group open one at a time, so the column keeps its height. */
  group?: string
  children: ReactNode
}

/** A side panel that folds down to its title, so everything beside the board fits the window. */
export function Fold({ title, note, startOpen = false, group, children }: FoldProps) {
  return (
    <details className={styles.panel} open={startOpen} name={group}>
      <summary className={styles.summary}>
        {title}
        {note !== undefined && <span className={styles.note}>{note}</span>}
      </summary>
      <div className={styles.body}>{children}</div>
    </details>
  )
}
