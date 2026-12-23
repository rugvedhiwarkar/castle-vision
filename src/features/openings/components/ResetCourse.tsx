import { useId, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { chapterKey, memoryStore, watchedStore } from '../persistence'
import { forgetCards } from '../progress'
import type { Card } from '../repertoire'
import styles from './ResetCourse.module.css'

interface ResetCourseProps {
  courseId: string
  courseTitle: string
  cards: readonly Card[]
  learnt: number
}

/** Forgets a course's learnt moves and review schedule, after an explicit confirmation. */
export function ResetCourse({ courseId, courseTitle, cards, learnt }: ResetCourseProps) {
  const [confirming, setConfirming] = useState(false)
  const questionId = useId()

  if (!confirming) {
    return (
      <Button onClick={() => setConfirming(true)}>
        <RotateCcw size={16} aria-hidden="true" />
        Reset progress
      </Button>
    )
  }

  return (
    <div className={styles.confirm} role="alertdialog" aria-labelledby={questionId}>
      <p id={questionId} className={styles.question}>
        Forget {learnt === 1 ? 'the one learnt move' : `all ${learnt} learnt moves`} in {courseTitle}? Lessons
        start again from the beginning, and their reviews are removed. This cannot be undone.
      </p>
      <div className={styles.actions}>
        <Button
          className={styles.danger}
          onClick={() => {
            memoryStore.set((memory) => forgetCards(memory, cards))
            const own = chapterKey(courseId, '')
            watchedStore.set((watched) =>
              Object.fromEntries(Object.entries(watched).filter(([key]) => !key.startsWith(own))),
            )
            setConfirming(false)
          }}
        >
          Reset progress
        </Button>
        <Button onClick={() => setConfirming(false)} autoFocus>
          Cancel
        </Button>
      </div>
    </div>
  )
}
