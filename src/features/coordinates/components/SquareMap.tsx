import { useId, useMemo } from 'react'
import { FILES, RANKS, type Color, type Square } from '@/lib/chess/square'
import { cx } from '@/lib/cx'
import { DRILL_LABELS, type DrillMode } from '../model'
import {
  assessSquares,
  weakestSquares,
  type SquareAssessment,
  type SquareLevel,
  type SquareRecords,
} from '../squareStats'
import styles from './SquareMap.module.css'

const WEAKEST_SHOWN = 3

const LEVEL_LABELS: Readonly<Record<SquareLevel, string>> = {
  weak: 'Needs work',
  shaky: 'Getting there',
  solid: 'Solid',
  unknown: 'Not enough answers',
}
const LEVELS = Object.keys(LEVEL_LABELS) as SquareLevel[]

function describe({ attempts, correct, typicalMs }: SquareAssessment): string {
  if (attempts === 0) return 'not asked yet'
  const score = `${correct} of ${attempts} right`
  return typicalMs === null ? score : `${score}, about ${(typicalMs / 1000).toFixed(1)}s`
}

interface SquareMapProps {
  records: SquareRecords
  mode: DrillMode
  orientation: Color
}

/** A map of the board coloured by how well the player knows each square in this drill. */
export function SquareMap({ records, mode, orientation }: SquareMapProps) {
  const headingId = useId()
  const assessment = useMemo(() => assessSquares(records), [records])
  const weakest = useMemo(() => weakestSquares(assessment, WEAKEST_SHOWN), [assessment])
  if (Object.keys(records).length === 0) return null

  const files = orientation === 'white' ? FILES : FILES.toReversed()
  const ranks = orientation === 'white' ? RANKS.toReversed() : RANKS
  const judged = [...assessment.values()].some(({ level }) => level !== 'unknown')

  return (
    <section className={styles.map} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        Your squares
        <span className={styles.scope}>
          {DRILL_LABELS[mode]} · {orientation}
        </span>
      </h2>

      <table className={styles.board}>
        <caption className="visually-hidden">
          How well you know each square, seen from {orientation}&apos;s side
        </caption>
        <tbody>
          {ranks.map((rank) => (
            <tr key={rank}>
              {files.map((file) => {
                const square: Square = `${file}${rank}`
                const entry = assessment.get(square)
                const level = entry?.level ?? 'unknown'
                return (
                  <td key={square} title={entry && `${square}: ${describe(entry)}`}>
                    <div className={cx(styles.cell, styles[level])}>
                      {square}
                      <span className="visually-hidden">: {LEVEL_LABELS[level]}</span>
                    </div>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <ul className={styles.legend}>
        {LEVELS.map((level) => (
          <li key={level}>
            <span className={cx(styles.swatch, styles[level])} aria-hidden="true" />
            {LEVEL_LABELS[level]}
          </li>
        ))}
      </ul>

      {weakest.length > 0 ? (
        <ol className={styles.weakest} aria-label="Squares to work on">
          {weakest.map((entry) => (
            <li key={entry.square}>
              <strong>{entry.square}</strong> {describe(entry)}
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.note}>
          {judged ? 'No weak squares right now.' : 'Each square gets a colour after two answers.'}
        </p>
      )}
    </section>
  )
}
