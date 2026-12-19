import { Fragment, useEffect, useRef } from 'react'
import { cx } from '@/lib/cx'
import type { Classification } from '../classification'
import { MoveMark } from './MoveMark'
import styles from './ReviewMoveList.module.css'

interface ReviewMoveListProps {
  sans: readonly string[]
  /** The mark of each move (index 0 = the first move), once the game is analysed. */
  marks: readonly (Classification | null)[]
  /** Whether White made the first move (false for games set up with Black to move). */
  whiteStarts: boolean
  /** The full move number of the first move. */
  firstMoveNumber: number
  shownPly: number
  onSelect: (ply: number) => void
  /** The player's own lines, each under the game move it branches from (ply 0: before the first). */
  sideLines?: readonly SideLineRow[]
  /** The side-line move on the board: its line's ply and how many of its moves are shown. */
  shownSide?: { ply: number; index: number } | null
  onSelectSide?: (ply: number, index: number) => void
  /** Sizes the list where its page lays it out, e.g. to fill a panel. */
  className?: string
}

export interface SideLineRow {
  ply: number
  sans: readonly string[]
}

const NO_SIDE_LINES: readonly SideLineRow[] = []

/** The game's moves in numbered pairs, each with its mark, and the player's own lines under them. */
export function ReviewMoveList({
  sans,
  marks,
  whiteStarts,
  firstMoveNumber,
  shownPly,
  onSelect,
  sideLines = NO_SIDE_LINES,
  shownSide = null,
  onSelectSide,
  className,
}: ReviewMoveListProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const sidePly = shownSide?.ply
  const sideIndex = shownSide?.index

  // Keep the shown move in view inside the list without scrolling the page.
  useEffect(() => {
    const container = scroller.current
    const active = container?.querySelector<HTMLElement>(
      sidePly === undefined ? `[data-ply="${shownPly}"]` : `[data-side="${sidePly}-${sideIndex}"]`,
    )
    if (!container) return
    if (!active) {
      if (shownPly === 0) container.scrollTop = 0
      return
    }
    const top = active.offsetTop
    if (top < container.scrollTop) container.scrollTop = top
    else if (top + active.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = top + active.offsetHeight - container.clientHeight
    }
  }, [shownPly, sidePly, sideIndex])

  // A leading gap keeps Black's first move in the right column when Black starts.
  const offset = whiteStarts ? 0 : 1
  const rows = Math.ceil((sans.length + offset) / 2)

  const cell = (slot: number) => {
    const index = slot - offset
    const san = sans[index]
    if (index < 0 || san === undefined) return <span className={styles.empty} />
    const ply = index + 1
    const mark = marks[index] ?? null
    return (
      <button
        type="button"
        className={cx(styles.move, ply === shownPly && (shownSide ? styles.branchFrom : styles.current))}
        aria-current={ply === shownPly && !shownSide}
        data-ply={ply}
        onClick={() => onSelect(ply)}
      >
        {mark && <MoveMark mark={mark} />}
        {san}
      </button>
    )
  }

  /** The row a game move sits in; -1 for the starting position. */
  const rowOf = (ply: number) => (ply === 0 ? -1 : Math.floor((ply - 1 + offset) / 2))
  const sideRows = (row: number) =>
    sideLines
      .filter((line) => rowOf(line.ply) === row)
      .map((line) => (
        <div key={`side-${line.ply}`} role="listitem" className={styles.side} aria-label="Your line">
          <span className={styles.branch} aria-hidden="true">
            ↳
          </span>
          {line.sans.map((san, index) => {
            const current = shownSide?.ply === line.ply && shownSide.index === index + 1
            return (
              <button
                // oxlint-disable-next-line react/no-array-index-key -- a line's moves are its positions
                key={index}
                type="button"
                className={cx(styles.sideMove, current && styles.current)}
                aria-current={current}
                data-side={`${line.ply}-${index + 1}`}
                onClick={() => onSelectSide?.(line.ply, index + 1)}
              >
                {san}
              </button>
            )
          })}
        </div>
      ))

  return (
    <div ref={scroller} className={cx(styles.root, className)} role="list" aria-label="Moves">
      {sideRows(-1)}
      {Array.from({ length: rows }, (_, row) => (
        <Fragment key={row}>
          <div role="listitem" className={styles.row}>
            <span className={styles.number}>{firstMoveNumber + row}.</span>
            {cell(row * 2)}
            {cell(row * 2 + 1)}
          </div>
          {sideRows(row)}
        </Fragment>
      ))}
    </div>
  )
}
