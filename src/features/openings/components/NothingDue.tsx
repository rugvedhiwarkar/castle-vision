import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { useWallClock } from '@/hooks/useWallClock'
import { formatWait } from '@/lib/format'
import type { MemoryBook } from '../progress'
import styles from './NothingDue.module.css'

interface NothingDueProps {
  title: string
  /** Memory of the cards in scope, to say when the next one is due. */
  memory: MemoryBook
  back: { href: string; label: string }
  children?: ReactNode
}

/** Shown instead of a drill when nothing is due. */
export function NothingDue({ title, memory, back, children }: NothingDueProps) {
  const now = useWallClock()
  const nextDue = Math.min(...Object.values(memory).map((entry) => entry.dueAt))

  return (
    <div className={styles.page}>
      <Link to={back.href} className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" />
        {back.label}
      </Link>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.lead}>
        {Number.isFinite(nextDue)
          ? `Nothing is due right now. The next move comes back ${formatWait(nextDue - now)}.`
          : 'Nothing to review yet: moves join your reviews once you learn them in a lesson.'}
      </p>
      {children && <div className={styles.actions}>{children}</div>}
    </div>
  )
}
