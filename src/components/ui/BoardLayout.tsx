import { use, useState, type ReactNode } from 'react'
import { cx } from '@/lib/cx'
import { ActionBarPlace, ActionBarSlot } from './actionBarSlot'
import styles from './BoardLayout.module.css'
import { useBesideBoard } from './useBesideBoard'

type Part = 'board' | 'left' | 'right'

interface Panel {
  label: string
  content: ReactNode
}

interface BoardLayoutProps {
  /** What the board is for, for screen readers. */
  label: string
  left: Panel
  right: Panel
  /** The order on a phone, where the parts are one column. */
  order: readonly [Part, Part, Part]
  /** Panels as tall as the board, with lists that scroll inside them and buttons at their foot. */
  fill?: boolean
  children: ReactNode
}

/**
 * A board with a panel right beside it on either side, as one centred group. The board takes the
 * window's height, or the size the player dragged it to, and the panels move with it. An ActionBar
 * inside lands at the foot of the right panel, or at the bottom of a window too narrow for both.
 */
export function BoardLayout({ label, left, right, order, fill = false, children }: BoardLayoutProps) {
  const beside = useBesideBoard()
  const windowSlot = use(ActionBarSlot)
  const [foot, setFoot] = useState<HTMLElement | null>(null)
  const sides = { left, right }

  return (
    <ActionBarPlace value={beside ? 'panel' : 'window'}>
      <ActionBarSlot value={beside ? foot : windowSlot}>
        <div
          className={cx(
            styles.layout,
            order.indexOf('left') < order.indexOf('right') && styles.leftFirst,
            fill && styles.fill,
          )}
          data-board-layout=""
        >
          {order.map((part) =>
            part === 'board' ? (
              <section key={part} className={styles.stage} aria-label={label}>
                {children}
              </section>
            ) : (
              <aside key={part} className={cx(styles.panel, styles[part])} aria-label={sides[part].label}>
                <div className={styles.body}>{sides[part].content}</div>
                {part === 'right' && <div ref={setFoot} className={styles.foot} />}
              </aside>
            ),
          )}
        </div>
      </ActionBarSlot>
    </ActionBarPlace>
  )
}
