import { useNavigate } from 'react-router'
import { useId, useMemo, useState } from 'react'
import { Check, Copy, Cpu, GraduationCap } from 'lucide-react'
import { StatTile } from '@/components/ui/StatTile'
import { AnalysisDialog } from '@/features/analysis/components/AnalysisDialog'
import { useClipboard } from '@/hooks/useClipboard'
import { cx } from '@/lib/cx'
import { INITIAL_FEN } from '@/lib/chess/position'
import { formatDate } from '@/lib/format'
import { describeTermination, opponentName, playerScore, toPgn, type Game } from '../game'
import { overallRecord, recordByRating } from '../stats'
import { reviewPlayedGame } from '../reviewPlayedGame'
import styles from './GameHistory.module.css'
import { COACH } from '@/features/coach/persona'

const RECENT_COUNT = 8

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

const RESULT_LABEL = { 1: 'Win', 0.5: 'Draw', 0: 'Loss' } as const
const RESULT_TONE = { 1: styles.win, 0.5: styles.draw, 0: styles.loss } as const

/** Score overall and per Maia rating, plus the latest games with their PGN. */
export function GameHistory({ games }: { games: readonly Game[] }) {
  const headingId = useId()
  const [showAll, setShowAll] = useState(false)
  const { feedback, copy } = useClipboard()
  const navigate = useNavigate()
  const overall = useMemo(() => overallRecord(games), [games])
  const byRating = useMemo(() => recordByRating(games), [games])
  const shown = showAll ? games : games.slice(0, RECENT_COUNT)
  const [analysing, setAnalysing] = useState<Game | null>(null)

  return (
    <section className={styles.root} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        Your games
      </h2>

      {games.length === 0 ? (
        <p className={styles.empty}>No games yet. Your results against each Maia rating will show up here.</p>
      ) : (
        <>
          <dl className={styles.stats}>
            <StatTile label="Played" value={overall.played} />
            <StatTile label="W / D / L" value={`${overall.wins}/${overall.draws}/${overall.losses}`} />
            <StatTile label="Score" value={percent(overall.score)} />
            <StatTile label="Performance" value={overall.performance ?? '—'} />
          </dl>

          <div className={styles.columns}>
            <table className={styles.table}>
              <caption className={styles.caption}>By opponent rating</caption>
              <thead>
                <tr>
                  <th scope="col">Rating</th>
                  <th scope="col">Games</th>
                  <th scope="col">W / D / L</th>
                  <th scope="col">Score</th>
                </tr>
              </thead>
              <tbody>
                {byRating.map((record) => (
                  <tr key={record.maiaRating}>
                    <th scope="row">{record.maiaRating}</th>
                    <td>{record.played}</td>
                    <td>
                      {record.wins}/{record.draws}/{record.losses}
                    </td>
                    <td>{percent(record.score)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className={styles.recent}>
              <h3 className={styles.caption}>Recent</h3>
              <ul className={styles.list}>
                {shown.map((game) => {
                  const score = playerScore(game) ?? 0
                  const copied = feedback?.key === game.id ? feedback : null
                  return (
                    <li key={game.id} className={styles.game}>
                      <span className={cx(styles.result, RESULT_TONE[score as 0 | 0.5 | 1])}>
                        {RESULT_LABEL[score as 0 | 0.5 | 1]}
                      </span>
                      <span className={styles.details}>
                        <span className={styles.opponent}>
                          <span
                            className={cx(
                              styles.side,
                              game.playerColor === 'white' ? styles.white : styles.black,
                            )}
                            title={`You played ${game.playerColor}`}
                            aria-label={`You played ${game.playerColor}`}
                          />
                          vs {opponentName(game)}
                        </span>
                        <span className={styles.meta}>
                          {plural(Math.ceil(game.moves.length / 2), 'move')}
                          {game.outcome && ` · ${describeTermination(game.outcome.termination)}`}
                          {game.takebacks > 0 && ` · ${plural(game.takebacks, 'takeback')}`}
                          {` · ${formatDate(game.endedAt ?? game.startedAt)}`}
                        </span>
                      </span>
                      <button
                        type="button"
                        className={styles.copy}
                        onClick={() =>
                          void reviewPlayedGame(game).then((path) => {
                            if (path) void navigate(path)
                          })
                        }
                        aria-label={`Review the game against ${opponentName(game)} with ${COACH.name}`}
                      >
                        <GraduationCap size={15} aria-hidden="true" />
                        Review
                      </button>
                      <button
                        type="button"
                        className={styles.copy}
                        onClick={() => setAnalysing(game)}
                        aria-label={`Analyse the game against ${opponentName(game)} with Stockfish`}
                      >
                        <Cpu size={15} aria-hidden="true" />
                        Analyse
                      </button>
                      <button
                        type="button"
                        className={styles.copy}
                        onClick={() => void copy(game.id, toPgn(game))}
                        aria-label={`Copy PGN of the game against ${opponentName(game)}`}
                      >
                        {copied?.ok ? (
                          <Check size={15} aria-hidden="true" />
                        ) : (
                          <Copy size={15} aria-hidden="true" />
                        )}
                        {copied ? (copied.ok ? 'Copied' : 'Copy failed') : 'PGN'}
                      </button>
                    </li>
                  )
                })}
              </ul>
              {games.length > RECENT_COUNT && (
                <button type="button" className={styles.more} onClick={() => setShowAll((value) => !value)}>
                  {showAll ? 'Show fewer' : `Show all ${games.length} games`}
                </button>
              )}
            </div>
          </div>
        </>
      )}
      {analysing && (
        <AnalysisDialog
          game={{ fen: INITIAL_FEN, moves: analysing.moves, orientation: analysing.playerColor }}
          title={`Your game against ${opponentName(analysing)}`}
          onClose={() => setAnalysing(null)}
        />
      )}
    </section>
  )
}
