import { Check } from 'lucide-react'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { basicsReviewPath } from '@/features/basics/paths'
import { basicsCardsStore } from '@/features/basics/practice'
import { dueCards } from '@/features/cards/conceptCards'
import { COURSE_BAND, motifById } from '@/features/middlegame/motifs'
import { motifReviewPath } from '@/features/middlegame/paths'
import { middlegameCardsStore } from '@/features/middlegame/persistence'
import { middlegameRule } from '@/features/middlegame/rules'
import { principleById } from '@/features/principles/catalogue'
import { newSetPath } from '@/features/woodpecker/paths'
import { usePersistentState } from '@/hooks/usePersistentState'
import { isPartWritten, type Course } from '../course'
import { progressOf, type MemoryBook } from '../progress'
import type { CompiledChapter } from '../repertoire'
import styles from './CourseExtras.module.css'

interface CourseExtrasProps {
  course: Course
  chapters: readonly CompiledChapter[]
  memory: MemoryBook
  now: number
}

/** A chapter counts as learnt once every question in its lesson has been answered. */
const learnt = (compiled: CompiledChapter | undefined, memory: MemoryBook, now: number): boolean => {
  if (!compiled) return false
  const { learnt: answered, total } = progressOf(compiled.cards, memory, now)
  return total > 0 && answered === total
}

/**
 * The course page's extras for a course of ideas (docs/plans/opening-principles-course.md, "Where
 * it lives in the app", and docs/plans/middlegame-course.md): the coach's rule list, growing as
 * chapters are learnt, the middlegame's review and Woodpecker sets, the glossary and the sources.
 */
export function CourseExtras({ course, chapters, memory, now }: CourseExtrasProps) {
  const byId = new Map(chapters.map((compiled) => [compiled.chapter.id, compiled]))
  const rules = course.chapters.flatMap((chapter) => {
    const done = learnt(byId.get(chapter.id), memory, now)
    return [
      ...(chapter.principles?.rules ?? []).map((rule) => ({ id: rule, text: principleById(rule).rule })),
      // A rule joins the list once its chapter is written: the list grows with the course.
      ...(chapter.pgn ? (chapter.middlegame?.rules ?? []) : []).map((rule) => ({
        id: rule,
        text: middlegameRule(rule).rule,
      })),
    ].map((rule) => ({ rule, chapter: chapter.title, done }))
  })
  const unique = rules.filter(
    (entry, index) => rules.findIndex((other) => other.rule.id === entry.rule.id) === index,
  )
  const middlegame = course.category === 'middlegame'
  const basics = course.category === 'basics'
  if (unique.length === 0 && !middlegame && !basics && !course.glossary && !course.sources) return null

  return (
    <div className={styles.extras}>
      {unique.length > 0 && (
        <section className={styles.panel} aria-labelledby="course-rules">
          <h2 id="course-rules" className={styles.heading}>
            The rules
          </h2>
          <p className={styles.note}>Each chapter adds a rule. Finish a chapter’s lesson to tick it.</p>
          <ol className={styles.rules} start={course.firstRule}>
            {unique.map(({ rule, chapter, done }) => (
              <li key={rule.id} className={done ? styles.done : undefined}>
                <span className={styles.tick} aria-hidden="true">
                  {done && <Check size={14} />}
                </span>
                <span>
                  {rule.text} <span className={styles.chapter}>({chapter})</span>
                  {done && <span className="visually-hidden"> Learnt.</span>}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {middlegame && <MiddlegamePractice course={course} now={now} />}
      {basics && <BasicsReview course={course} now={now} />}
      {course.glossary && (
        <section className={styles.panel} aria-labelledby="course-glossary">
          <h2 id="course-glossary" className={styles.heading}>
            Glossary
          </h2>
          <dl className={styles.glossary}>
            {course.glossary.map(({ term, meaning }) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {course.sources && (
        <section className={styles.panel} aria-labelledby="course-sources">
          <h2 id="course-sources" className={styles.heading}>
            Sources
          </h2>
          <ul className={styles.sources}>
            {course.sources.map((source) => (
              <li key={source}>{source}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** The middlegame's review of missed ideas, and Woodpecker sets from its finished parts. */
function MiddlegamePractice({ course, now }: { course: Course; now: number }) {
  const [cards] = usePersistentState(middlegameCardsStore)
  const due = dueCards(cards, now).length
  const parts = (course.parts ?? []).filter((part) => part.woodpecker && isPartWritten(course, part))
  return (
    <section className={styles.panel} aria-labelledby="course-practice">
      <h2 id="course-practice" className={styles.heading}>
        Keep it fresh
      </h2>
      <p className={styles.note}>
        Ideas you miss come back as new positions, mixed together and without their names.
      </p>
      <div className={styles.practice}>
        {due > 0 ? (
          <ButtonLink to={motifReviewPath(course.id)} variant="primary">
            Review {due} {due === 1 ? 'idea' : 'ideas'}
          </ButtonLink>
        ) : (
          <span className={styles.note}>Nothing to review right now.</span>
        )}
        {parts.map((part) => (
          <ButtonLink
            key={part.title}
            to={newSetPath({
              name: part.title,
              themes: (part.woodpecker ?? []).flatMap((motif) => motifById(motif).themes),
              range: [COURSE_BAND.min, COURSE_BAND.max],
            })}
          >
            Woodpecker set: {part.title}
          </ButtonLink>
        ))}
      </div>
    </section>
  )
}

/** The beginners' review: a rule missed in practice or a test comes back with a fresh exercise. */
function BasicsReview({ course, now }: { course: Course; now: number }) {
  const [cards] = usePersistentState(basicsCardsStore)
  const due = dueCards(cards, now).length
  return (
    <section className={styles.panel} aria-labelledby="course-review">
      <h2 id="course-review" className={styles.heading}>
        Keep the rules fresh
      </h2>
      <p className={styles.note}>
        A rule you miss in practice or a test comes back later with a new exercise.
      </p>
      <div className={styles.practice}>
        {due > 0 ? (
          <ButtonLink to={basicsReviewPath(course.id)} variant="primary">
            Review {due} {due === 1 ? 'rule' : 'rules'}
          </ButtonLink>
        ) : (
          <span className={styles.note}>Nothing to review right now.</span>
        )}
      </div>
    </section>
  )
}
