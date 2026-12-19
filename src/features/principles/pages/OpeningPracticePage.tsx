import { use } from 'react'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { dueCards } from '@/features/cards/conceptCards'
import { COACH } from '@/features/coach/persona'
import styles from '@/features/endgames/pages/EndgamesPage.module.css'
import { chapterSide } from '@/features/openings/course'
import { COURSES } from '@/features/openings/courses'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import type { Color } from '@/lib/chess/square'
import { principleById, type Principle } from '../catalogue'
import { loadExercises, rulesWithExercises } from '../exercises'
import { PRINCIPLE_REVIEW_PATH, ruleExercisesPath, rulePlayoutPath } from '../paths'
import { principleCardsStore, principleResultsStore } from '../persistence'

interface PractisedRule {
  principle: Principle
  chapter: string
  side: Color
}

/** The rules the written chapters teach, in course order, each once: only those can be practised. */
function practisedRules(): PractisedRule[] {
  const all = COURSES.flatMap((course) =>
    course.chapters.flatMap((chapter) =>
      chapter.pgn && chapter.principles
        ? chapter.principles.rules.map((rule) => ({
            principle: principleById(rule),
            chapter: chapter.title,
            side: chapterSide(course, chapter),
          }))
        : [],
    ),
  )
  return all.filter(
    (entry, index) => all.findIndex((other) => other.principle.id === entry.principle.id) === index,
  )
}

/**
 * `/opening-practice`: every rule learnt so far, as fresh exercises or a play-out of the first
 * twelve moves against Maia, with the rule-breaker mode for practising the punishment.
 */
export function OpeningPracticePage() {
  const pool = use(loadExercises())
  const withExercises = rulesWithExercises(pool)
  const [results] = usePersistentState(principleResultsStore)
  const [cards] = usePersistentState(principleCardsStore)
  const now = useWallClock()
  const due = dueCards(cards, now).length
  const rules = practisedRules()

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>opening practice</h1>
        <p className={styles.lead}>
          Practise the rules of the opening outside the course. Exercises ask for the move that follows a
          rule; a play-out is the first twelve moves against Maia at your level, and {COACH.name} stops you
          when you break a rule. In rule-breaker games Maia sometimes breaks one on purpose, for you to
          punish. The Advanced course’s rules are played on from a named opening to move 15. Rules you miss
          come back for review.
        </p>
        {due > 0 && (
          <ButtonLink to={PRINCIPLE_REVIEW_PATH} variant="primary">
            Review: {due} due
          </ButtonLink>
        )}
      </header>

      {rules.length === 0 ? (
        <p className={styles.lead}>No rules yet: they appear here as you meet them in the course.</p>
      ) : (
        <ul className={styles.list}>
          {rules.map(({ principle, chapter, side }) => {
            const played = results[principle.id]
            return (
              <li key={principle.id} className={styles.card}>
                <h2 className={styles.cardTitle}>{principle.title}</h2>
                <p className={styles.goal}>{principle.rule}</p>
                <p className={styles.summary}>From the chapter “{chapter}”.</p>
                <p className={styles.meta}>
                  {played
                    ? `${played.played} played · ${played.solved} solved · ${played.clean} clean`
                    : 'Not played yet'}
                </p>
                <div className={styles.actions}>
                  {withExercises.has(principle.id) && (
                    <ButtonLink to={ruleExercisesPath(principle.id)} variant="primary">
                      Exercises
                    </ButtonLink>
                  )}
                  <ButtonLink to={rulePlayoutPath(principle.id, { side })}>Play out</ButtonLink>
                  {/* The Advanced rules are played from a named opening, where Maia plays her own game. */}
                  {principle.course === 'foundation' && (
                    <ButtonLink to={rulePlayoutPath(principle.id, { side, ruleBreaker: true })}>
                      Rule-breaker
                    </ButtonLink>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
