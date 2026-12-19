import { formatDate } from '@/lib/format'
import styles from './AccuracyChart.module.css'

const WIDTH = 600
const HEIGHT = 120
/** Accuracy below this is rare enough to sit at the bottom edge. */
const FLOOR = 40

interface AccuracyChartProps {
  points: readonly { at: number; accuracy: number }[]
  /** What the points are, for screen readers. */
  subject?: string
}

/** The owner's accuracy game by game, oldest on the left, with the average as a dashed line. */
export function AccuracyChart({ points, subject = 'analysed games' }: AccuracyChartProps) {
  if (points.length < 2) return null
  const yOf = (accuracy: number) => HEIGHT - ((Math.max(FLOOR, accuracy) - FLOOR) / (100 - FLOOR)) * HEIGHT
  const xOf = (index: number) => (index / (points.length - 1)) * WIDTH
  const line = points
    .map((point, index) => `${xOf(index).toFixed(1)},${yOf(point.accuracy).toFixed(1)}`)
    .join(' ')
  const average = points.reduce((sum, point) => sum + point.accuracy, 0) / points.length
  const first = points[0]
  const last = points.at(-1)
  return (
    <figure className={styles.figure}>
      <svg
        className={styles.chart}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Your accuracy over your last ${points.length} ${subject}, averaging ${Math.round(average)}%`}
      >
        <line className={styles.average} x1={0} x2={WIDTH} y1={yOf(average)} y2={yOf(average)} />
        <polyline className={styles.line} points={line} />
      </svg>
      <figcaption className={styles.caption}>
        <span>{first && first.at > 0 ? formatDate(first.at) : ''}</span>
        <span>average {Math.round(average)}%</span>
        <span>{last && last.at > 0 ? formatDate(last.at) : ''}</span>
      </figcaption>
    </figure>
  )
}
