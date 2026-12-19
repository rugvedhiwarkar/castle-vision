import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { cx } from '@/lib/cx'
import styles from './MoveList.module.css'

interface MoveListProps {
  sans: readonly string[]
  /** Ply whose position is on the board (0 = start). */
  shownPly: number
  onSelect: (ply: number) => void
  /** Take the height the parent gives it, scrolling inside, instead of a fixed height. */
  fill?: boolean
}

/** Moves in numbered pairs; each move is a button that shows the position after it. */
export function MoveList({ sans, shownPly, onSelect, fill = false }: MoveListProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const lastPly = sans.length

  // Keep the shown move in view inside the list (without scrolling the page).
  useEffect(() => {
    const container = scroller.current
    const active = container?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!container) return
    if (!active) {
      container.scrollTop = shownPly === 0 ? 0 : container.scrollHeight
      return
    }
    // The scroller is the positioned ancestor, so offsetTop is relative to it.
    const top = active.offsetTop
    if (top < container.scrollTop) container.scrollTop = top
    else if (top + active.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = top + active.offsetHeight - container.clientHeight
    }
  }, [shownPly])

  const rows = Array.from({ length: Math.ceil(sans.length / 2) }, (_, row) => row)

  const moveButton = (index: number) => {
    const san = sans[index]
    if (san === undefined) return <span className={styles.empty} />
    const ply = index + 1
    return (
      <button
        type="button"
        className={cx(styles.move, ply === shownPly && styles.current)}
        aria-current={ply === shownPly}
        onClick={() => onSelect(ply)}
      >
        {san}
      </button>
    )
  }

  return (
    <div className={cx(styles.root, fill && styles.fill)}>
      <div ref={scroller} className={styles.scroller} role="list" aria-label="Moves">
        {rows.length === 0 ? (
          <p className={styles.placeholder}>No moves yet.</p>
        ) : (
          rows.map((row) => (
            <div key={row} role="listitem" className={styles.row}>
              <span className={styles.number}>{row + 1}.</span>
              {moveButton(row * 2)}
              {moveButton(row * 2 + 1)}
            </div>
          ))
        )}
      </div>

      <div className={styles.nav} role="group" aria-label="Review moves">
        <button
          type="button"
          aria-label="First position"
          disabled={shownPly === 0}
          onClick={() => onSelect(0)}
        >
          <ChevronsLeft size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Previous move"
          disabled={shownPly === 0}
          onClick={() => onSelect(shownPly - 1)}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Next move"
          disabled={shownPly === lastPly}
          onClick={() => onSelect(shownPly + 1)}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Latest position"
          disabled={shownPly === lastPly}
          onClick={() => onSelect(lastPly)}
        >
          <ChevronsRight size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
