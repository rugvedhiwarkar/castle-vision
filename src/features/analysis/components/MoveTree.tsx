import { useEffect, useRef, type ReactNode } from 'react'
import { cx } from '@/lib/cx'
import { ROOT, type AnalysisTree } from '../tree'
import styles from './MoveTree.module.css'

interface MoveTreeProps {
  tree: AnalysisTree
  onSelect: (id: number) => void
}

/**
 * The moves as text, Lichess style: the line continues inline and each alternative sits in
 * brackets after the move it replaces, e.g. "1. e4 (1. d4 d5) 1… e5".
 */
export function MoveTree({ tree, onSelect }: MoveTreeProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const current = tree.current

  // Keep the current move in view inside the list without scrolling the page.
  useEffect(() => {
    const container = scroller.current
    const active = container?.querySelector<HTMLElement>(`[data-node="${current}"]`)
    if (!container || !active) return
    const top = active.offsetTop
    if (top < container.scrollTop) container.scrollTop = top
    else if (top + active.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = top + active.offsetHeight - container.clientHeight
    }
  }, [current])

  const move = (id: number, showNumber: boolean): ReactNode => {
    const node = tree.nodes[id]
    if (!node?.move) return null
    const { san, color, moveNumber } = node.move
    const number = color === 'white' ? `${moveNumber}.` : showNumber ? `${moveNumber}…` : null
    return (
      <span key={id} className={styles.step}>
        {number && <span className={styles.number}>{number}</span>}
        <button
          type="button"
          className={cx(styles.move, id === tree.current && styles.current)}
          aria-current={id === tree.current}
          data-node={id}
          onClick={() => onSelect(id)}
        >
          {san}
        </button>
      </span>
    )
  }

  /** The line after `parentId`, with every alternative in brackets where it branches off. */
  const line = (parentId: number, numberFirst: boolean): ReactNode[] => {
    const out: ReactNode[] = []
    let parent = tree.nodes[parentId]
    let showNumber = numberFirst
    while (parent) {
      const [main, ...alternatives] = parent.children
      if (main === undefined) break
      out.push(move(main, showNumber))
      for (const alternative of alternatives) {
        out.push(
          <span key={`v${alternative}`} className={styles.variation}>
            {move(alternative, true)}
            {line(alternative, false)}
          </span>,
        )
      }
      showNumber = alternatives.length > 0
      parent = tree.nodes[main]
    }
    return out
  }

  const moves = line(ROOT, true)
  return (
    <div ref={scroller} className={styles.root} aria-label="Moves">
      {moves.length === 0 ? (
        <p className={styles.placeholder}>Move a piece to start a line.</p>
      ) : (
        <p className={styles.text}>{moves}</p>
      )}
    </div>
  )
}
