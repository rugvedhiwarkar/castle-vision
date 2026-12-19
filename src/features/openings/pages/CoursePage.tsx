import { use } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { chapterTestPath } from '@/features/endgames/paths'
import { testKey, testResultsStore, type TestResult } from '@/features/endgames/drills/tests'
import { ChapterCard } from '../components/ChapterCard'
import { CourseExtras } from '../components/CourseExtras'
import { ResetCourse } from '../components/ResetCourse'
import { chapterSide } from '../course'
import { findCourse } from '../courses'
import { loadOpeningNames } from '../openingNames'
import { drillPath } from '../paths'
import { memoryStore } from '../persistence'
import { progressOf } from '../progress'
import { repertoireFor } from '../repertoire'
import styles from './CoursePage.module.css'

export function CoursePage() {
  const { courseId = '' } = useParams()
  const course = findCourse(courseId)
  const names = use(loadOpeningNames())
  const [memory] = usePersistentState(memoryStore)
  const [tests] = usePersistentState(testResultsStore)
  const now = useWallClock()
  if (!course) return null

  const repertoire = repertoireFor(course)
  const reviewNoun =
    course.kind === 'lessons' ? { one: 'idea', many: 'ideas' } : { one: 'move', many: 'moves' }
  const progress = progressOf(repertoire.cards, memory, now)
  const compiledById = new Map(repertoire.chapters.map((compiled) => [compiled.chapter.id, compiled]))

  return (
    <div className={styles.page}>
      <Link to="/courses" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" />
        All courses
      </Link>

      <header className={styles.intro}>
        <h1 className={styles.title}>{course.title}</h1>
        <p className={styles.side}>
          {course.category === 'basics'
            ? 'Lessons for anyone new to chess'
            : course.kind === 'lessons'
              ? 'Lessons from both sides of the board'
              : `You play ${course.side === 'white' ? 'White' : 'Black'}`}
        </p>
        <p className={styles.lead}>{course.description}</p>
        {progress.total > 0 && (
          <div className={styles.progress}>
            <ProgressBar value={progress.learnt / progress.total} label={`${course.title} progress`} />
            <span className={styles.progressText}>
              {progress.learnt} / {progress.total} moves learnt
              {progress.due > 0 && ` · ${progress.due} due`}
            </span>
          </div>
        )}
        {progress.learnt > 0 && (
          <div className={styles.actions}>
            {progress.due > 0 && (
              <ButtonLink to={drillPath(course.id)} variant="primary">
                Review {progress.due} due {progress.due === 1 ? reviewNoun.one : reviewNoun.many}
              </ButtonLink>
            )}
            <ButtonLink to={drillPath(course.id, true)}>Practise learnt {reviewNoun.many}</ButtonLink>
            <ResetCourse courseTitle={course.title} cards={repertoire.cards} learnt={progress.learnt} />
          </div>
        )}
      </header>

      <ol className={styles.chapters}>
        {course.chapters.map((chapter, index) => {
          const compiled = compiledById.get(chapter.id)
          return compiled ? (
            <ChapterCard
              key={chapter.id}
              courseId={course.id}
              number={index + 1}
              compiled={compiled}
              side={chapterSide(course, chapter)}
              names={names}
              memory={memory}
              now={now}
              explorer={course.category === 'openings'}
              notation={course.category !== 'basics'}
            />
          ) : (
            <li key={chapter.id} className={styles.planned}>
              <span className={styles.plannedNumber}>{index + 1}</span>
              <div>
                <h3 className={styles.plannedTitle}>{chapter.title}</h3>
                <p className={styles.plannedSummary}>{chapter.summary}</p>
              </div>
              {chapter.test ? (
                <TestLink
                  courseId={course.id}
                  chapterId={chapter.id}
                  result={tests[testKey(course.id, chapter.id)]}
                />
              ) : (
                <span className={styles.soon}>Coming soon</span>
              )}
            </li>
          )
        })}
      </ol>

      <CourseExtras course={course} chapters={repertoire.chapters} memory={memory} now={now} />
    </div>
  )
}

/** A test chapter's way in, with the best score so far. */
function TestLink({
  courseId,
  chapterId,
  result,
}: {
  courseId: string
  chapterId: string
  result?: TestResult
}) {
  return (
    <div className={styles.test}>
      {result && (
        <span className={styles.testScore}>
          Best {result.best} / {result.total}
        </span>
      )}
      <ButtonLink to={chapterTestPath(courseId, chapterId)} variant={result ? 'secondary' : 'primary'}>
        {result ? 'Take it again' : 'Take the test'}
      </ButtonLink>
    </div>
  )
}
