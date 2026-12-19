import { useId } from 'react'
import { Search } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { SegmentedControl, type SegmentedOption } from '@/components/ui/SegmentedControl'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { COACH } from '@/features/coach/persona'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { CourseCard } from '@/features/openings/components/CourseCard'
import { suitsLevel, type Course } from '@/features/openings/course'
import { COURSES } from '@/features/openings/courses'
import { dueItems } from '@/features/openings/drill'
import { REVIEW_PATH } from '@/features/openings/paths'
import { memoryStore } from '@/features/openings/persistence'
import { progressOf, type MemoryBook } from '@/features/openings/progress'
import { repertoireFor } from '@/features/openings/repertoire'
import { COURSE_CATEGORIES, type CourseCategory } from './catalogue'
import {
  NO_FILTER,
  STATUS_LABELS,
  courseStatus,
  filterCourses,
  isFiltering,
  readFilter,
  suitedFirst,
  writeFilter,
  type CourseFilter,
  type CourseStatus,
} from './courseFilter'
import styles from './CoursesPage.module.css'

/** Categories in catalogue order that have at least one course. */
const OFFERED = COURSE_CATEGORIES.filter((category) =>
  COURSES.some((course) => course.category === category.id),
)

const CATEGORY_OPTIONS: readonly SegmentedOption<CourseFilter['category']>[] = [
  { value: 'all', label: 'All' },
  ...OFFERED.map((category) => ({ value: category.id, label: category.title })),
]

const STATUS_OPTIONS: readonly SegmentedOption<CourseFilter['status']>[] = [
  { value: 'all', label: 'All' },
  ...(Object.entries(STATUS_LABELS) as [CourseStatus, string][]).map(([value, label]) => ({ value, label })),
]

/** Every course in one place, by category, with search and filters. */
export function CoursesPage() {
  const [memory] = usePersistentState(memoryStore)
  const now = useWallClock()
  const [params, setParams] = useSearchParams()
  const searchId = useId()
  const filter = readFilter(
    params,
    OFFERED.map((category) => category.id),
  )
  const due = dueItems(COURSES, memory, now).length

  // Typing replaces the address entry, so Back leaves the page rather than undoing keystrokes.
  const update = (patch: Partial<CourseFilter>) =>
    setParams(writeFilter({ ...filter, ...patch }), { replace: true })

  const statusOf = (course: Course) => courseStatus(progressOf(repertoireFor(course).cards, memory, now))
  const rating = activeProfile(useProfiles()).level?.rating ?? null
  const shown = suitedFirst(filterCourses(COURSES, filter, statusOf), rating)
  const sections = OFFERED.map((category) => ({
    category,
    courses: shown.filter((course) => course.category === category.id),
  })).filter((section) => section.courses.length > 0)

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>courses</h1>
        <p className={styles.lead}>Structured lessons, taught step by step by {COACH.name}.</p>
        {due > 0 && (
          <ButtonLink to={REVIEW_PATH} variant="primary">
            Daily review: {due} due
          </ButtonLink>
        )}
      </header>

      {COURSES.length === 0 ? (
        <p className={styles.empty}>No courses yet. New courses will appear here once they are ready.</p>
      ) : (
        <>
          <search className={styles.toolbar}>
            <label className={styles.search} htmlFor={searchId}>
              <Search size={16} aria-hidden="true" />
              <span className="visually-hidden">Search courses</span>
              <input
                id={searchId}
                type="search"
                placeholder="Search courses and chapters…"
                value={filter.query}
                onChange={(event) => update({ query: event.target.value })}
              />
            </label>
            {OFFERED.length > 1 && (
              <SegmentedControl
                label="Category"
                hideLabel
                value={filter.category}
                options={CATEGORY_OPTIONS}
                onChange={(category) => update({ category })}
              />
            )}
            <SegmentedControl
              label="Progress"
              hideLabel
              value={filter.status}
              options={STATUS_OPTIONS}
              onChange={(status) => update({ status })}
            />
          </search>

          {sections.length === 0 ? (
            <div className={styles.empty}>
              <p className={styles.emptyText}>No courses match.</p>
              <Button onClick={() => setParams(writeFilter(NO_FILTER), { replace: true })}>
                Clear filters
              </Button>
            </div>
          ) : (
            <>
              {isFiltering(filter) && (
                <p className={styles.count} role="status">
                  {shown.length} of {COURSES.length} {COURSES.length === 1 ? 'course' : 'courses'}
                </p>
              )}
              {sections.map(({ category, courses }) => (
                <CategorySection
                  key={category.id}
                  category={category}
                  courses={courses}
                  memory={memory}
                  now={now}
                  rating={rating}
                />
              ))}
            </>
          )}
        </>
      )}
    </div>
  )
}

function CategorySection({
  category,
  courses,
  memory,
  now,
  rating,
}: {
  category: CourseCategory
  courses: readonly Course[]
  memory: MemoryBook
  now: number
  rating: number | null
}) {
  const headingId = useId()
  const { title, icon: Icon, description } = category
  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <div className={styles.sectionHeader}>
        <div>
          <h2 id={headingId} className={styles.heading}>
            <Icon size={18} aria-hidden="true" />
            {title}
          </h2>
          <p className={styles.sectionText}>{description}</p>
        </div>
      </div>
      <ul className={styles.list}>
        {courses.map((course) => (
          <CourseCard
            key={course.id}
            course={course}
            memory={memory}
            now={now}
            suitsYou={rating !== null && suitsLevel(course, rating)}
          />
        ))}
      </ul>
    </section>
  )
}
