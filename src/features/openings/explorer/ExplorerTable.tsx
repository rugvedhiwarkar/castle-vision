import { Check, Star } from 'lucide-react'
import type { ExplorerMove, ExplorerPosition, Results } from '@/lib/lichess/explorer'
import { applyMove } from '@/lib/chess/position'
import { parseUci } from '@/lib/chess/uci'
import type { RepertoireMark } from './repertoireIndex'
import styles from './ExplorerTable.module.css'

interface ExplorerTableProps {
  fen: string
  position: ExplorerPosition
  marks: ReadonlyMap<string, readonly RepertoireMark[]>
  onPlay: (uci: string) => void
}

const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })
const percent = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 100))

/** Repertoire moves Lichess does not list (too rare in this selection) still get a row. */
function withRepertoireMoves(fen: string, position: ExplorerPosition, marks: ExplorerTableProps['marks']) {
  const listed = new Set(position.moves.map((move) => move.uci))
  const extra: ExplorerMove[] = []
  for (const uci of marks.keys()) {
    if (listed.has(uci)) continue
    const san = applyMove(fen, parseUci(uci))?.san
    if (san) extra.push({ uci, san, averageRating: null, white: 0, draws: 0, black: 0, total: 0 })
  }
  return [...position.moves, ...extra]
}

function ResultBar({ white, draws, black, total }: Results) {
  if (total === 0) return <span className={styles.none}>no games</span>
  const segments = [
    { key: 'white', value: white, className: styles.white, label: 'White wins' },
    { key: 'draws', value: draws, className: styles.draw, label: 'Draws' },
    { key: 'black', value: black, className: styles.black, label: 'Black wins' },
  ]
  return (
    <span className={styles.bar}>
      {segments.map(({ key, value, className, label }) => {
        const share = percent(value, total)
        return (
          <span
            key={key}
            className={className}
            style={{ flexGrow: value }}
            title={`${label}: ${share}%`}
            aria-label={`${label} ${share}%`}
          >
            {share >= 12 ? `${share}%` : ''}
          </span>
        )
      })}
    </span>
  )
}

function MarkBadges({ marks }: { marks: readonly RepertoireMark[] | undefined }) {
  if (!marks?.length) return null
  return (
    <span className={styles.badges}>
      {marks.map((mark) =>
        mark.kind === 'yours' ? (
          <span key={mark.courseId} className={styles.yours} title={`Your move in ${mark.courseTitle}`}>
            <Star size={12} aria-hidden="true" />
            {mark.courseTitle}
          </span>
        ) : (
          <span key={mark.courseId} className={styles.prepared} title={`Prepared in ${mark.courseTitle}`}>
            <Check size={12} aria-hidden="true" />
            prepared
          </span>
        ),
      )}
    </span>
  )
}

/** Move statistics for a position, most played first, with the courses' moves marked. */
export function ExplorerTable({ fen, position, marks, onPlay }: ExplorerTableProps) {
  const rows = withRepertoireMoves(fen, position, marks)

  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Move</th>
          <th scope="col" className={styles.number}>
            Played
          </th>
          <th scope="col">White · draw · Black</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((move) => (
          <tr key={move.uci}>
            <td>
              <button type="button" className={styles.move} onClick={() => onPlay(move.uci)}>
                {move.san}
              </button>
              <MarkBadges marks={marks.get(move.uci)} />
            </td>
            <td className={styles.number}>
              <span className={styles.share}>{percent(move.total, position.total)}%</span>
              <span className={styles.games}>{compact.format(move.total)}</span>
            </td>
            <td className={styles.results}>
              <ResultBar {...move} />
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">All</th>
          <td className={styles.number}>
            <span className={styles.games}>{compact.format(position.total)}</span>
          </td>
          <td className={styles.results}>
            <ResultBar {...position} />
          </td>
        </tr>
      </tfoot>
    </table>
  )
}
