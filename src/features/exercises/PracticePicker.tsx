import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { OutlineList, type OutlineGroup, type OutlineRow } from '@/components/ui/OutlineList'
import styles from './PracticePicker.module.css'

interface PracticePickerProps {
  /** The page's heading. */
  title: string
  /** What the list holds, for assistive technology and the fold on a phone: "Rules". */
  itemsLabel: string
  /** Cards due for review, and where they are reviewed. */
  review?: { due: number; to: string }
  /** Folding parts, or a short list of its own, which shows its count beside the title. */
  items: readonly (OutlineRow | OutlineGroup)[]
  currentId: string
  /** A switch between lists, above the list. */
  children?: ReactNode
}

/** Left of a practice page's board: its title, the review when one is due, and what can be practised. */
export function PracticePicker({
  title,
  itemsLabel,
  review,
  items,
  currentId,
  children,
}: PracticePickerProps) {
  const rows = items.flatMap((item) => ('rows' in item ? item.rows : [item]))
  const count = `${rows.filter(({ status }) => status === 'done').length} of ${rows.length}`
  return (
    <nav className={styles.panel} aria-label={itemsLabel}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{title}</h1>
          {review && review.due > 0 && (
            <Link to={review.to} className={styles.review}>
              Review {review.due}
            </Link>
          )}
          {!review && <span className={styles.count}>{count} done</span>}
        </div>
        {children}
      </header>
      <OutlineList items={items} currentId={currentId} stay fold={{ label: itemsLabel, count }} />
    </nav>
  )
}
