import { ButtonLink } from '@/components/ui/ButtonLink'
import { ProgressBar } from '@/components/ui/ProgressBar'
import type { Course } from '../course'
import { progressOf, type MemoryBook } from '../progress'
import { coursePath, drillPath } from '../paths'
import { repertoireFor } from '../repertoire'
import styles from './CourseCard.module.css'

interface CourseCardProps {
  course: Course
  memory: MemoryBook
  now: number
  /** The course was written for the player's level. */
  suitsYou?: boolean
}

export function CourseCard({ course, memory, now, suitsYou = false }: CourseCardProps) {
  const repertoire = repertoireFor(course)
  const progress = progressOf(repertoire.cards, memory, now)
  // A test chapter has no lesson to write: it is ready as soon as it is listed.
  const written = repertoire.chapters.length + course.chapters.filter((chapter) => chapter.test).length
  const ready = written > 0

  return (
    <li className={styles.card}>
      <div className={styles.header}>
        <h3 className={styles.title}>{course.title}</h3>
        <div className={styles.badges}>
          {suitsYou && <span className={styles.suits}>Suits your level</span>}
          {course.kind === 'lessons' ? (
            <span className={styles.badge}>Lessons</span>
          ) : (
            <span className={styles.badge} data-side={course.side}>
              {course.side === 'white' ? 'White' : 'Black'}
            </span>
          )}
        </div>
      </div>
      <p className={styles.tagline}>{course.tagline}</p>
      <p className={styles.meta}>
        For players about {course.level.min}–{course.level.max} ·{' '}
        {ready
          ? `${written} of ${course.chapters.length} ${course.kind === 'lessons' ? 'lessons' : 'chapters'} ready · ${progress.total} moves to learn`
          : `${course.chapters.length} chapters planned · coming soon`}
      </p>
      {ready && (
        <div className={styles.progress}>
          <ProgressBar
            value={progress.total ? progress.learnt / progress.total : 0}
            label={`${course.title} progress`}
          />
          <span className={styles.progressText}>
            {progress.learnt} / {progress.total}
          </span>
        </div>
      )}
      <div className={styles.actions}>
        <ButtonLink to={coursePath(course.id)} variant={ready ? 'primary' : 'secondary'}>
          {ready ? 'Open course' : 'See the outline'}
        </ButtonLink>
        {progress.due > 0 && <ButtonLink to={drillPath(course.id)}>Review {progress.due}</ButtonLink>}
      </div>
    </li>
  )
}
