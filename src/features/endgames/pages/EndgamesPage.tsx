import { ButtonLink } from '@/components/ui/ButtonLink'
import { COACH } from '@/features/coach/persona'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { ENDINGS, goalText } from '../catalogue'
import { conceptCardsStore, dueEndings } from '../drills/cards'
import { endgameResultsStore } from '../persistence'
import { drillsPath, ENDGAME_REVIEW_PATH, endingPath } from '../paths'
import styles from './EndgamesPage.module.css'

/** The practice page: every ending as drills or a play-out against perfect defence. */
export function EndgamesPage() {
  const [results] = usePersistentState(endgameResultsStore)
  const [cards] = usePersistentState(conceptCardsStore)
  const now = useWallClock()
  const due = dueEndings(cards, now).length

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>endgames</h1>
        <p className={styles.lead}>
          Drill the key moves, or play the basic endings out to the end. {COACH.name} defends perfectly, with
          the tablebase behind him, and stops you as soon as a move throws the result away. Endings you miss
          come back for review.
        </p>
        {due > 0 && (
          <ButtonLink to={ENDGAME_REVIEW_PATH} variant="primary">
            Review: {due} due
          </ButtonLink>
        )}
      </header>

      <ul className={styles.list}>
        {ENDINGS.map((ending) => {
          const played = results[ending.id]
          return (
            <li key={ending.id} className={styles.card}>
              <h2 className={styles.cardTitle}>{ending.title}</h2>
              <p className={styles.summary}>{ending.summary}</p>
              <p className={styles.goal}>{goalText(ending.goal)}</p>
              <p className={styles.meta}>
                {played
                  ? `${played.played} played · ${played.solved} solved · ${played.clean} clean`
                  : 'Not played yet'}
              </p>
              <div className={styles.actions}>
                <ButtonLink to={endingPath(ending.id)} variant="primary">
                  Play out
                </ButtonLink>
                <ButtonLink to={drillsPath(ending.id)}>Drills</ButtonLink>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
