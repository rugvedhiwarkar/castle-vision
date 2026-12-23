import type { Color } from '@/lib/chess/square'
import { cx } from '@/lib/cx'
import { development } from '../rules'
import styles from './DevelopmentCounter.module.css'

interface DevelopmentCounterProps {
  fen: string
  /** The player's side, listed first. */
  player: Color
}

const SIDES: Readonly<Record<Color, string>> = { white: 'White', black: 'Black' }

/**
 * The strip beside the board in opening lessons and play-outs
 * (docs/plans/opening-principles-course.md, "Board drawings"): for each side, how many knights
 * and bishops are out, whether the king has castled, and how much of the centre it covers. A small
 * table, three short lines at any width, so the board above it keeps its room in a short window.
 */
export function DevelopmentCounter({ fen, player }: DevelopmentCounterProps) {
  const sides: Color[] = player === 'white' ? ['white', 'black'] : ['black', 'white']
  return (
    <table className={styles.counter}>
      <caption className="visually-hidden">Development</caption>
      <thead>
        <tr>
          <td />
          <th scope="col">Pieces out</th>
          <th scope="col">Castled</th>
          <th scope="col">Centre squares</th>
        </tr>
      </thead>
      <tbody>
        {sides.map((side) => {
          const { minorsOut, castled, centreSquares } = development(fen, side)
          return (
            <tr key={side}>
              <th scope="row" className={styles.name}>
                <span className={cx(styles.dot, styles[side])} aria-hidden="true" />
                {side === player ? 'You' : SIDES[side]}
              </th>
              <td className={minorsOut === 4 ? styles.done : undefined}>{minorsOut} of 4</td>
              <td className={castled ? styles.done : undefined}>{castled ? 'yes' : 'no'}</td>
              <td>{centreSquares} of 4</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
