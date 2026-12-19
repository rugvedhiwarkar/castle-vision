import { useState } from 'react'
import { ArrowLeft, ChevronLeft, Compass } from 'lucide-react'
import { Link, useLoaderData } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { useHotkeys } from '@/hooks/useHotkeys'
import { INITIAL_FEN } from '@/lib/chess/position'
import { cx } from '@/lib/cx'
import { explorerPath } from '../explorer/explorerLine'
import { formatMoves } from '../notation'
import { coursePath } from '../paths'
import { lineCount, movesAlong, whiteEval, type DraftMove } from '../tree/draftTree'
import { END_LABELS, RULE_DESCRIPTIONS, RULE_LABELS } from '../tree/draftLabels'
import type { draftLoader } from './courseLoader'
import styles from './DraftPage.module.css'

const percent = (share: number) => `${Math.round(share * 100)}%`
const day = (iso: string) => iso.slice(0, 10)

/** A built tree, clicked through on the board with the numbers behind every move. */
export function DraftPage() {
  const { course, title, draft } = useLoaderData<typeof draftLoader>()
  const [path, setPath] = useState<readonly number[]>([])
  const line = movesAlong(draft, path)
  const current = line.at(-1)
  const options = current ? current.children : draft.moves
  const { rules, statsFetched, builtAt } = draft.provenance

  const go = (next: readonly number[]) => setPath(next)
  useHotkeys((event) => {
    if (event.key === 'ArrowLeft' && path.length > 0) go(path.slice(0, -1))
    else if (event.key === 'ArrowRight' && options.length > 0) go([...path, 0])
    else return
    event.preventDefault()
  })

  return (
    <div className={styles.page}>
      <Link to={coursePath(course.id)} className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" />
        {course.title}
      </Link>
      <header className={styles.header}>
        <p className={styles.kicker}>Draft tree</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.meta}>
          {lineCount(draft.moves)} lines · built {day(builtAt)}
          {statsFetched && ` · statistics from ${day(statsFetched.from)}`} · Lichess {rules.ratings[0]}–
          {(rules.ratings.at(-1) ?? 0) + 200}, {rules.speeds.join(' and ')} · replies of{' '}
          {percent(rules.coverShare)}+ · practical moves within {(rules.toleranceCp / 100).toFixed(2)}
        </p>
      </header>

      <div className={styles.layout}>
        <div className={styles.stage}>
          <Chessboard
            fen={current?.fenAfter ?? INITIAL_FEN}
            orientation={course.side}
            lastMove={current ? [current.uci.from, current.uci.to] : null}
            label={current ? `After ${formatMoves(line)}` : 'Starting position'}
          />
          <div className={styles.controls}>
            <Button onClick={() => go([])} disabled={path.length === 0}>
              Start
            </Button>
            <Button onClick={() => go(path.slice(0, -1))} disabled={path.length === 0}>
              <ChevronLeft size={16} aria-hidden="true" />
              Back
            </Button>
            <ButtonLink to={explorerPath(line)}>
              <Compass size={16} aria-hidden="true" />
              Explorer
            </ButtonLink>
          </div>
        </div>

        <div className={styles.panel}>
          <nav aria-label="Moves so far" className={styles.crumbs}>
            {line.length === 0 ? (
              <span className={styles.muted}>Starting position</span>
            ) : (
              line.map((move, index) => (
                <button
                  key={path.slice(0, index + 1).join('.')}
                  type="button"
                  className={cx(styles.crumb, index === line.length - 1 && styles.crumbCurrent)}
                  onClick={() => go(path.slice(0, index + 1))}
                >
                  {formatMoves([move])}
                </button>
              ))
            )}
          </nav>

          {current && <MoveNote move={current} />}

          {options.length > 0 ? (
            <section aria-labelledby="draft-next" className={styles.card}>
              <h2 id="draft-next" className={styles.cardTitle}>
                {options[0]?.byPlayer ? 'Your move' : 'Black’s replies'}
              </h2>
              <div className={styles.tableScroll}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Move</th>
                      <th scope="col">Played</th>
                      <th scope="col">Score</th>
                      <th scope="col">Engine</th>
                      <th scope="col">Why</th>
                    </tr>
                  </thead>
                  <tbody>
                    {options.map((move, index) => (
                      <tr key={move.san}>
                        <td>
                          <button type="button" className={styles.move} onClick={() => go([...path, index])}>
                            {formatMoves([move])}
                          </button>
                        </td>
                        <td>{move.note?.stats ? percent(move.note.stats.share) : '—'}</td>
                        <td>{move.note?.stats ? percent(move.note.stats.score) : '—'}</td>
                        <td>{engineText(move)}</td>
                        <td>{move.note ? RULE_LABELS[move.note.rule] : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className={styles.hint}>
                Played: share of games at this level. Score: how the side making the move does. Engine:
                Stockfish, from White’s side. Arrow keys step through the tree.
              </p>
            </section>
          ) : (
            current && (
              <p className={styles.end}>
                {current.note?.end ? END_LABELS[current.note.end] : 'End of the line.'}
              </p>
            )
          )}
        </div>
      </div>
    </div>
  )
}

function engineText(move: DraftMove): string {
  const evaluation = move.note?.eval
  if (!evaluation || evaluation.cp === null) return '—'
  return whiteEval(evaluation.cp, move.byPlayer ? 'white' : 'black')
}

function MoveNote({ move }: { move: DraftMove }) {
  const note = move.note
  if (!note) return null
  const { stats, eval: evaluation } = note
  const mover = move.byPlayer ? 'white' : 'black'
  return (
    <section aria-labelledby="draft-why" className={styles.card}>
      <h2 id="draft-why" className={styles.cardTitle}>
        Why {formatMoves([move])}: {RULE_LABELS[note.rule]}
      </h2>
      <p className={styles.text}>{RULE_DESCRIPTIONS[note.rule]}</p>
      <dl className={styles.facts}>
        {stats && (
          <>
            <dt>Played</dt>
            <dd>
              {percent(stats.share)} of {stats.of.toLocaleString()} games
            </dd>
            <dt>Score</dt>
            <dd>{percent(stats.score)} for the side that played it</dd>
          </>
        )}
        {evaluation && (
          <>
            <dt>Engine</dt>
            <dd>
              {evaluation.cp === null ? 'not in its top five' : whiteEval(evaluation.cp, mover)}; best{' '}
              {evaluation.bestSan} {whiteEval(evaluation.bestCp, mover)} (
              {evaluation.source === 'stockfish' ? 'local Stockfish' : 'Lichess cloud'}, depth{' '}
              {evaluation.depth})
            </dd>
          </>
        )}
        {note.lossCp !== null && (
          <>
            <dt>Loses</dt>
            <dd>{(note.lossCp / 100).toFixed(2)} pawns</dd>
          </>
        )}
      </dl>
    </section>
  )
}
