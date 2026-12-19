import { useMemo } from 'react'
import { Link } from 'react-router'
import { lessonPath } from '@/features/openings/paths'
import { principleById } from '../catalogue'
import { CHECK_MOVES, openingSlips, slipText, type GameCheckInput } from '../gameCheck'
import styles from './OpeningCheck.module.css'

/** The Opening Principles course, whose lessons the check links to. */
const COURSE_ID = 'opening-principles'

/**
 * After a game: the opening rules the player broke in their first twelve moves, each with a link to
 * the lesson that teaches it (docs/plans/opening-principles-course.md, "Principles check on games").
 */
export function OpeningCheck(props: GameCheckInput) {
  const { startFen, moves, sans, color, scores } = props
  const slips = useMemo(
    () => openingSlips({ startFen, moves, sans, color, scores }),
    [startFen, moves, sans, color, scores],
  )
  const myMoves = Math.ceil((moves.length - (color === 'white' ? 0 : 1)) / 2)
  if (myMoves < 1) return null
  return (
    <section className={styles.panel} aria-labelledby="opening-check-title">
      <h2 id="opening-check-title" className={styles.title}>
        Opening principles
      </h2>
      {slips.length === 0 ? (
        <p>
          {myMoves >= CHECK_MOVES
            ? `You kept the opening rules in your first ${CHECK_MOVES} moves.`
            : 'You kept the opening rules for as long as the game lasted.'}
        </p>
      ) : (
        <ul className={styles.list}>
          {slips.map((slip) => {
            const principle = principleById(slip.principle)
            return (
              <li key={slip.kind} className={styles.slip}>
                <span className={styles.move}>
                  {slip.san
                    ? `${slip.moveNumber}${color === 'white' ? '.' : '...'} ${slip.san}`
                    : `Move ${slip.moveNumber}`}
                </span>
                <span>{slipText(slip)}</span>
                <Link className={styles.lesson} to={lessonPath(COURSE_ID, principle.chapter, 'replay')}>
                  Lesson: {principle.title}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {!scores && <p className={styles.note}>Analyse the game to have the engine check these too.</p>}
    </section>
  )
}
