import type { RoundState } from '../model'
import styles from './QuizCard.module.css'

/** Stands in for the board in the blind drill: the question is all there is to look at. */
export function QuizCard({ round }: { round: RoundState }) {
  const question =
    round.status === 'running' ? round.quiz?.question : 'Colours, diagonals and knight moves, with no board.'
  return <p className={styles.card}>{question}</p>
}
