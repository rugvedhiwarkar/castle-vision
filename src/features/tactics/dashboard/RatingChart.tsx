import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { formatDate } from '@/lib/format'
import styles from './RatingChart.module.css'

export interface RatingPoint {
  at: number
  rating: number
  solved: boolean
}

const HEIGHT = 200
const PAD = { top: 12, right: 12, bottom: 24, left: 44 }
const GRID_LINES = 4

/** Round numbers for the y axis: steps of 10, 25, 50, 100 … whichever gives ~4 lines. */
function niceTicks(min: number, max: number): number[] {
  const span = Math.max(max - min, 20)
  const steps = [10, 25, 50, 100, 200, 250, 500]
  const step = steps.find((candidate) => span / candidate <= GRID_LINES) ?? 1000
  const first = Math.floor(min / step) * step
  const ticks: number[] = []
  for (let value = first; value <= max + step; value += step) {
    ticks.push(value)
    if (value >= max) break
  }
  return ticks
}

/**
 * The puzzle rating after each round of the period, one point per round so bursts of
 * training read as clearly as the days between them. A crosshair (pointer or arrow keys)
 * reads off any round.
 */
export function RatingChart({ points }: { points: readonly RatingPoint[] }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(240, entry.contentRect.width))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const geometry = useMemo(() => {
    const ratings = points.map((point) => point.rating)
    const ticks = niceTicks(Math.min(...ratings), Math.max(...ratings))
    const low = ticks[0] ?? 0
    const high = ticks.at(-1) ?? 1
    const plotWidth = width - PAD.left - PAD.right
    const plotHeight = HEIGHT - PAD.top - PAD.bottom
    const x = (index: number) =>
      PAD.left + (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth)
    const y = (rating: number) => PAD.top + (1 - (rating - low) / (high - low || 1)) * plotHeight
    const path = points
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point.rating).toFixed(1)}`)
      .join('')
    return { ticks, x, y, path, plotWidth }
  }, [points, width])

  if (points.length === 0) return null
  const first = points[0]
  const last = points.at(-1)
  const activePoint = active === null ? null : points[active]

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - bounds.left - PAD.left) / geometry.plotWidth
    setActive(Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1)))))
  }

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, Home: -Infinity, End: Infinity }[event.key]
    if (step === undefined) return
    event.preventDefault()
    setActive((current) => Math.max(0, Math.min(points.length - 1, (current ?? points.length - 1) + step)))
  }

  return (
    <div ref={containerRef} className={styles.root}>
      <svg
        width={width}
        height={HEIGHT}
        className={styles.svg}
        role="img"
        tabIndex={0}
        aria-label={`Puzzle rating over ${points.length} rounds, from ${Math.round(first?.rating ?? 0)} to ${Math.round(last?.rating ?? 0)}. Use the arrow keys to read each round.`}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
      >
        {geometry.ticks.map((tick) => (
          <g key={tick}>
            <line
              className={styles.grid}
              x1={PAD.left}
              x2={width - PAD.right}
              y1={geometry.y(tick)}
              y2={geometry.y(tick)}
            />
            <text
              className={styles.axis}
              x={PAD.left - 8}
              y={geometry.y(tick)}
              textAnchor="end"
              dominantBaseline="middle"
            >
              {tick}
            </text>
          </g>
        ))}
        {first && (
          <text className={styles.axis} x={PAD.left} y={HEIGHT - 6}>
            {formatDate(first.at)}
          </text>
        )}
        {last && points.length > 1 && (
          <text className={styles.axis} x={width - PAD.right} y={HEIGHT - 6} textAnchor="end">
            {formatDate(last.at)}
          </text>
        )}
        <path className={styles.line} d={geometry.path} />
        {points.length === 1 && first && (
          <circle className={styles.dot} cx={geometry.x(0)} cy={geometry.y(first.rating)} r={4} />
        )}
        {activePoint && active !== null && (
          <g>
            <line
              className={styles.crosshair}
              x1={geometry.x(active)}
              x2={geometry.x(active)}
              y1={PAD.top}
              y2={HEIGHT - PAD.bottom}
            />
            <circle
              className={styles.dot}
              cx={geometry.x(active)}
              cy={geometry.y(activePoint.rating)}
              r={4}
            />
          </g>
        )}
      </svg>
      {activePoint && active !== null && (
        <div
          className={styles.tooltip}
          style={{ left: Math.min(Math.max(geometry.x(active), 70), width - 70) }}
          role="status"
        >
          <strong className={styles.tooltipValue}>{Math.round(activePoint.rating)}</strong>
          <span className={styles.tooltipLabel}>
            {activePoint.solved ? 'solved' : 'missed'} · {formatDate(activePoint.at)}
          </span>
        </div>
      )}
    </div>
  )
}
