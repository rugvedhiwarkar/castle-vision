import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { OutlineList, type OutlineRow } from '@/components/ui/OutlineList'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { useWallClock } from '@/hooks/useWallClock'
import { usePersistentState } from '@/hooks/usePersistentState'
import { cx } from '@/lib/cx'
import type { Course } from '../course'
import { isPart, type Outline, type OutlineChapter } from '../outline'
import { coursePath, drillPath } from '../paths'
import { memoryStore } from '../persistence'
import { progressOf } from '../progress'
import { repertoireFor } from '../repertoire'
import styles from './CourseOutline.module.css'

interface CourseOutlineProps {
  course: Course
  outline: Outline
  /** The chapter on the board. */
  currentId: string | undefined
  /** Where choosing a chapter leads. */
  linkTo: (entry: OutlineChapter) => string
  /** On the course's own page, where its title is the page's heading and choosing a chapter stays put. */
  home?: { infoOpen: boolean; onToggleInfo: () => void }
}

/** Left of the board: the course, how far the player is, and its chapters folded into parts. */
export function CourseOutline({ course, outline, currentId, linkTo, home }: CourseOutlineProps) {
  const [memory] = usePersistentState(memoryStore)
  const { due } = progressOf(repertoireFor(course).cards, memory, useWallClock())
  const count = `${outline.done} of ${outline.chapters.length}`

  const row = (entry: OutlineChapter): OutlineRow => {
    const planned = entry.status === 'planned'
    return {
      id: entry.chapter.id,
      title: entry.chapter.title,
      status: entry.status === 'planned' ? 'new' : entry.status,
      to: home !== undefined || !planned ? linkTo(entry) : null,
      ...(planned && { note: 'soon' }),
    }
  }

  return (
    <nav className={styles.outline} aria-label={`${course.title}: chapters`}>
      <header className={styles.header}>
        <Link to="/courses" className={styles.back}>
          <ArrowLeft size={16} aria-hidden="true" />
          All courses
        </Link>
        {home ? (
          <h1 className={styles.title}>{course.title}</h1>
        ) : (
          <Link to={coursePath(course.id)} className={styles.title}>
            {course.title}
          </Link>
        )}
        <ProgressBar value={outline.done / outline.chapters.length} label={`${course.title} progress`} />
        <div className={styles.meta}>
          {count} done
          <span className={styles.links}>
            {due > 0 && (
              <Link to={drillPath(course.id)} className={styles.link}>
                Review {due}
              </Link>
            )}
            {home && (
              <button
                type="button"
                className={cx(styles.link, styles.info)}
                aria-expanded={home.infoOpen}
                onClick={home.onToggleInfo}
              >
                Course info
              </button>
            )}
          </span>
        </div>
      </header>
      <OutlineList
        items={outline.items.map((item) =>
          isPart(item) ? { title: item.title, done: item.done, rows: item.chapters.map(row) } : row(item),
        )}
        currentId={currentId}
        stay={home !== undefined}
        fold={{ label: 'Chapters', count }}
      />
    </nav>
  )
}
