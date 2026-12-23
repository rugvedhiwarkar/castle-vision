import { useState } from 'react'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { DrillSession } from '../components/DrillSession'
import { NothingDue } from '../components/NothingDue'
import { COURSES } from '../courses'
import { dueItems } from '../drill'
import { memoryStore } from '../persistence'

const BACK = { href: '/courses', label: 'Courses' }

/** Every due move from every course, in one session. */
export function ReviewPage() {
  // Fixed when the page opens: moves falling due mid-session wait for the next one.
  const [items] = useState(() => dueItems(COURSES, memoryStore.get(), Date.now()))

  if (items.length === 0) {
    return (
      <NothingDue title="Daily Review" memory={memoryStore.get()} back={BACK}>
        <ButtonLink to="/courses" variant="primary">
          Choose a course
        </ButtonLink>
      </NothingDue>
    )
  }
  return <DrillSession items={items} record title="Daily Review" back={BACK} />
}
