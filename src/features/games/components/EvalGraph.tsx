import type { MouseEvent } from 'react'
import type { Judgement } from '../review'
import styles from './EvalGraph.module.css'

const WIDTH = 600
const HEIGHT = 110

interface EvalGraphProps {
  /** White's winning percentage per position; null where not analysed yet. */
  whiteWinPercents: readonly (number | null)[]
  /** Judgement of the move that led to each position (index = ply), if any. */
  judgements: readonly (Judgement | null)[]
  shownPly: number
  onSelect: (ply: number) => void
}

const yOf = (percent: number) => HEIGHT * (1 - percent / 100)

/** The game's evaluation over time; White's share is the light area. Click to jump to a move. */
export function EvalGraph({ whiteWinPercents, judgements, shownPly, onSelect }: EvalGraphProps) {
  const last = Math.max(1, whiteWinPercents.length - 1)
  const xOf = (ply: number) => (ply / last) * WIDTH
  const known = whiteWinPercents.flatMap((percent, ply) =>
    percent === null ? [] : [[ply, percent] as const],
  )
  const line = known.map(([ply, percent]) => `${xOf(ply).toFixed(1)},${yOf(percent).toFixed(1)}`).join(' ')
  const lastKnown = known.at(-1)
  const area =
    known.length > 1 && lastKnown
      ? `M0,${HEIGHT} L${line.replaceAll(' ', ' L')} L${xOf(lastKnown[0]).toFixed(1)},${HEIGHT} Z`
      : null

  const select = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left) / box.width
    onSelect(Math.min(last, Math.max(0, Math.round(ratio * last))))
  }

  return (
    <svg
      className={styles.graph}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="Evaluation over the game; click to go to a move"
      onClick={select}
    >
      <rect className={styles.black} width={WIDTH} height={HEIGHT} />
      {area && <path className={styles.white} d={area} />}
      <line className={styles.midline} x1={0} x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} />
      {known.map(([ply, percent]) => {
        const judgement = judgements[ply]
        return judgement && judgement !== 'inaccuracy' ? (
          // A short bar rather than a circle: the graph stretches sideways, which would squash a dot.
          <line
            key={ply}
            className={styles[judgement]}
            x1={xOf(ply)}
            x2={xOf(ply)}
            y1={yOf(percent) - 7}
            y2={yOf(percent) + 7}
          />
        ) : null
      })}
      <line className={styles.cursor} x1={xOf(shownPly)} x2={xOf(shownPly)} y1={0} y2={HEIGHT} />
    </svg>
  )
}
