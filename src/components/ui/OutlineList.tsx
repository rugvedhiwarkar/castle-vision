import { Check, ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { cx } from '@/lib/cx'
import styles from './OutlineList.module.css'
import { useBesideBoard } from './useBesideBoard'

export interface OutlineRow {
  id: string
  title: string
  status: 'done' | 'started' | 'new'
  /** Null while there is nothing to open yet. */
  to: string | null
  /** A word at the end of the row. */
  note?: string
}

export interface OutlineGroup {
  title: string
  done: number
  rows: readonly OutlineRow[]
}

interface OutlineListProps {
  /** Rows on their own, and groups that fold. */
  items: readonly (OutlineRow | OutlineGroup)[]
  /** The row on the board; its group starts open. */
  currentId: string | undefined
  /** Choosing a row changes what this page shows, so it replaces the address and keeps the scroll. */
  stay?: boolean
  /** What the rows are and how many are done, on the fold that holds them on a phone. */
  fold: { label: string; count: string }
}

const isGroup = (item: OutlineRow | OutlineGroup): item is OutlineGroup => 'rows' in item

/** Brings the current row into view inside the list, without scrolling the page. */
const showCurrent = (list: HTMLElement | null) => {
  const current = list?.querySelector<HTMLElement>('[aria-current]')
  if (list && current) list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2
}

/** The list left of a board: what there is to choose, folded into parts, with what is done ticked. */
export function OutlineList({ items, currentId, stay = false, fold }: OutlineListProps) {
  const beside = useBesideBoard()
  const row = (entry: OutlineRow) => (
    <li key={entry.id}>
      <Row row={entry} current={entry.id === currentId} stay={stay} />
    </li>
  )
  const list = (
    <ol className={styles.list} ref={showCurrent}>
      {items.map((item) =>
        isGroup(item) ? (
          <li key={item.title}>
            <details open={item.rows.some(({ id }) => id === currentId)}>
              <summary className={styles.part}>
                <ChevronRight size={16} aria-hidden="true" className={styles.chevron} />
                {item.title}
                <span className={styles.count}>
                  {item.done} of {item.rows.length}
                </span>
              </summary>
              <ol className={styles.rows}>{item.rows.map(row)}</ol>
            </details>
          </li>
        ) : (
          row(item)
        ),
      )}
    </ol>
  )
  if (beside) return list
  // Folded away again once a row is chosen.
  return (
    <details key={currentId} className={styles.fold}>
      <summary className={styles.part}>
        <ChevronRight size={16} aria-hidden="true" className={styles.chevron} />
        {fold.label}
        <span className={styles.count}>{fold.count}</span>
      </summary>
      {list}
    </details>
  )
}

function Row({
  row: { title, status, to, note },
  current,
  stay,
}: {
  row: OutlineRow
  current: boolean
  stay: boolean
}) {
  const content = (
    <>
      <span className={cx(styles.mark, styles[status])} aria-hidden="true">
        {status === 'done' && <Check size={12} strokeWidth={3} />}
      </span>
      <span>
        {title}
        {status === 'done' && <span className="visually-hidden"> (done)</span>}
      </span>
      {note && <span className={styles.count}>{note}</span>}
    </>
  )
  return to === null ? (
    <span className={styles.row}>{content}</span>
  ) : (
    <Link
      to={to}
      replace={stay}
      preventScrollReset={stay}
      className={cx(styles.row, current && styles.current)}
      aria-current={current ? 'page' : undefined}
    >
      {content}
    </Link>
  )
}
