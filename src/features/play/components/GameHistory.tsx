import { useNavigate } from 'react-router'
import { useMemo, useState } from 'react'
import { Check, Copy, Cpu, GraduationCap } from 'lucide-react'
import { Fold } from '@/components/ui/Fold'
import { AnalysisDialog } from '@/features/analysis/components/AnalysisDialog'
import { useClipboard } from '@/hooks/useClipboard'
import { INITIAL_FEN } from '@/lib/chess/position'
import { formatDate } from '@/lib/format'
import { describeTermination, opponentName, playerScore, toPgn, type Game } from '../game'
import { overallRecord, recordByRating } from '../stats'
import { reviewPlayedGame } from '../reviewPlayedGame'
import styles from './GameHistory.module.css'
import { COACH } from '@/features/coach/persona'

const RECENT_COUNT = 8

/** Only one of the two panels is open at a time, so the column keeps its height. */
const FOLDS = 'play-history'

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

const RESULT_LABEL = { 1: 'Win', 0.5: 'Draw', 0: 'Loss' } as const
const RESULT_TONE = { 1: styles.win, 0.5: styles.draw, 0: styles.loss } as const

/** The player's games beside the board, folded to their totals. Nothing until there is a game. */
export function GameHistory({ games }: { games: readonly Game[] }) {
  const [showAll, setShowAll] = useState(false)
  const { feedback, copy } = useClipboard()
  const navigate = useNavigate()
  const overall = useMemo(() => overallRecord(games), [games])
  const byRating = useMemo(() => recordByRating(games), [games])
  const shown = showAll ? games : games.slice(0, RECENT_COUNT)
  const [analysing, setAnalysing] = useState<Game | null>(null)

  if (games.length === 0) return null

  return (
    <>
      <Fold title="Games" note={overall.played} group={FOLDS}>
        <ul className={styles.list}>
          {shown.map((game) => {
            const score = (playerScore(game) ?? 0) as 0 | 0.5 | 1
            const copied = feedback?.key === game.id ? feedback : null
            const against = `the game against ${opponentName(game)}`
            const facts = [
              `You played ${game.playerColor}`,
              plural(Math.ceil(game.moves.length / 2), 'move'),
              game.outcome && describeTermination(game.outcome.termination),
              game.takebacks > 0 && plural(game.takebacks, 'takeback'),
            ].filter(Boolean)
            return (
              <li key={game.id} className={styles.game} title={facts.join(' · ')}>
                <span className={styles.details}>
                  <span className={styles.opponent}>{opponentName(game)}</span>
                  <span className={styles.meta}>
                    <span className={RESULT_TONE[score]}>{RESULT_LABEL[score]}</span>
                    {` · ${formatDate(game.endedAt ?? game.startedAt)}`}
                  </span>
                </span>
                <button
                  type="button"
                  className={styles.action}
                  onClick={() =>
                    void reviewPlayedGame(game).then((path) => {
                      if (path) void navigate(path)
                    })
                  }
                  title={`Review with ${COACH.name}`}
                  aria-label={`Review ${against} with ${COACH.name}`}
                >
                  <GraduationCap size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => setAnalysing(game)}
                  title="Analyse with Stockfish"
                  aria-label={`Analyse ${against} with Stockfish`}
                >
                  <Cpu size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => void copy(game.id, toPgn(game))}
                  title={copied && !copied.ok ? 'Copy failed' : 'Copy PGN'}
                  aria-label={`Copy PGN of ${against}`}
                >
                  {copied?.ok ? (
                    <Check size={15} aria-hidden="true" />
                  ) : (
                    <Copy size={15} aria-hidden="true" />
                  )}
                </button>
              </li>
            )
          })}
        </ul>
        {/* The copy button is only an icon, so its result is said in words here. */}
        <span className="visually-hidden" role="status">
          {feedback && (feedback.ok ? 'PGN copied' : 'Copy failed')}
        </span>
        {games.length > RECENT_COUNT && (
          <button type="button" className={styles.more} onClick={() => setShowAll((value) => !value)}>
            {showAll ? 'Show fewer' : `Show all ${games.length} games`}
          </button>
        )}
      </Fold>

      <Fold title="Results" note={percent(overall.score)} group={FOLDS}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Rating</th>
              <th scope="col">W / D / L</th>
              <th scope="col">Score</th>
            </tr>
          </thead>
          <tbody>
            {byRating.map((record) => (
              <tr key={record.maiaRating}>
                <th scope="row">{record.maiaRating}</th>
                <td>
                  {record.wins}/{record.draws}/{record.losses}
                </td>
                <td>{percent(record.score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {overall.performance !== null && (
          <p className={styles.performance}>
            Performance <strong>{overall.performance}</strong>
          </p>
        )}
      </Fold>

      {analysing && (
        <AnalysisDialog
          game={{ fen: INITIAL_FEN, moves: analysing.moves, orientation: analysing.playerColor }}
          title={`Your game against ${opponentName(analysing)}`}
          onClose={() => setAnalysing(null)}
        />
      )}
    </>
  )
}
