import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { BESIDE_BOARD } from '@/components/ui/useBesideBoard'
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
import { drillPath } from '../paths'
import { repertoireFor, type CompiledChapter } from '../repertoire'
import { ResetCourse } from './ResetCourse'
import styles from './CourseInfo.module.css'

interface CourseInfoProps {
  course: Course
  chapters: readonly CompiledChapter[]
  memory: MemoryBook
  now: number
  onClose: () => void
}

type Section = 'about' | 'rules' | 'glossary' | 'sources'

/** A chapter counts as learnt once every question in its lesson has been answered. */
const learnt = (compiled: CompiledChapter | undefined, memory: MemoryBook, now: number): boolean => {
  if (!compiled) return false
  const { learnt: answered, total } = progressOf(compiled.cards, memory, now)
  return total > 0 && answered === total
}

/** On a phone the panel is below the board, out of sight of the link that opened it. */
const showOnPhone = (panel: HTMLElement | null) => {
  if (panel && !window.matchMedia(BESIDE_BOARD).matches) panel.scrollIntoView({ block: 'start' })
}

/**
 * Right of the course page's board in place of the chapter, opened by "Course info": what the
 * course is about with its review and progress, the coach's rule list, growing as chapters are
 * learnt, the glossary and the sources (docs/plans/opening-principles-course.md, "Where it lives in the app").
 */
export function CourseInfo({ course, chapters, memory, now, onClose }: CourseInfoProps) {
  const [section, setSection] = useState<Section>('about')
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
  const sections: { value: Section; label: string }[] = [
    { value: 'about', label: 'About' },
    ...(unique.length > 0 ? [{ value: 'rules' as const, label: 'Rules' }] : []),
    ...(course.glossary ? [{ value: 'glossary' as const, label: 'Glossary' }] : []),
    ...(course.sources ? [{ value: 'sources' as const, label: 'Sources' }] : []),
  ]

  return (
    <section ref={showOnPhone} className={styles.info} aria-labelledby="course-info">
      <header className={styles.header}>
        <h2 id="course-info" className={styles.heading}>
          Course info
        </h2>
        <button type="button" className={styles.close} aria-label="Close course info" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      {sections.length > 1 && (
        <SegmentedControl
          label="Show"
          hideLabel
          quiet
          value={section}
          options={sections}
          onChange={setSection}
        />
      )}
      {/* Each section starts at its top. */}
      <div key={section} className={styles.body}>
        {section === 'about' && <About course={course} memory={memory} now={now} />}
        {section === 'rules' && (
          <>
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
          </>
        )}
        {section === 'glossary' && (
          <dl className={styles.glossary}>
            {course.glossary?.map(({ term, meaning }) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{meaning}</dd>
              </div>
            ))}
          </dl>
        )}
        {section === 'sources' && (
          <ul className={styles.sources}>
            {course.sources?.map((source) => (
              <li key={source}>{source}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

/** What the course teaches, its review, and the player's progress to practise or start over. */
function About({ course, memory, now }: { course: Course; memory: MemoryBook; now: number }) {
  const { cards } = repertoireFor(course)
  const { learnt: known, total } = progressOf(cards, memory, now)
  return (
    <>
      <p className={styles.lead}>{course.description}</p>
      {course.kind !== 'lessons' && (
        <p className={styles.side}>You play {course.side === 'white' ? 'White' : 'Black'}</p>
      )}
      {course.category === 'middlegame' && <MiddlegamePractice course={course} now={now} />}
      {course.category === 'basics' && <BasicsReview course={course} now={now} />}
      {known > 0 && (
        <section className={styles.part} aria-labelledby="course-progress">
          <h3 id="course-progress" className={styles.partHeading}>
            Your progress
          </h3>
          <p className={styles.note}>
            {known} / {total} moves learnt
          </p>
          <div className={styles.practice}>
            <ButtonLink to={drillPath(course.id, true)}>
              Practise learnt {course.kind === 'lessons' ? 'ideas' : 'moves'}
            </ButtonLink>
            <ResetCourse courseId={course.id} courseTitle={course.title} cards={cards} learnt={known} />
          </div>
        </section>
      )}
    </>
  )
}

/** The middlegame's review of missed ideas, and Woodpecker sets from its finished parts. */
function MiddlegamePractice({ course, now }: { course: Course; now: number }) {
  const [cards] = usePersistentState(middlegameCardsStore)
  const due = dueCards(cards, now).length
  const parts = (course.parts ?? []).filter((part) => part.woodpecker && isPartWritten(course, part))
  return (
    <section className={styles.part} aria-labelledby="course-practice">
      <h3 id="course-practice" className={styles.partHeading}>
        Keep it fresh
      </h3>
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
    <section className={styles.part} aria-labelledby="course-review">
      <h3 id="course-review" className={styles.partHeading}>
        Keep the rules fresh
      </h3>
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
