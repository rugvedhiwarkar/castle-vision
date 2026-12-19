import { use, useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { dueCards, reviewCard } from '@/features/cards/conceptCards'
import styles from '@/features/endgames/pages/EndgamesPage.module.css'
import { ScoredExerciseScreen } from '@/features/exercises/ScoredExerciseScreen'
import { findCourse } from '@/features/openings/courses'
import { coursePath } from '@/features/openings/paths'
import type { Grade } from '@/features/openings/srs'
import { reviewGrade } from '@/features/principles/persistence'
import { defaultRng } from '@/lib/random'
import { PracticeSummary } from '../components/PracticeSummary'
import { PuzzleStep } from '../components/PuzzleStep'
import { loadIdeaExercises, type IdeaExercise } from '../exercises'
import { addSeen, middlegameCardsStore, seenPositionsStore } from '../persistence'
import { loadPuzzleSets } from '../puzzleSets'
import { reviewItemId, reviewQueue, type ReviewItem } from '../review'
import { useIdeaRun } from '../useIdeaRun'

const TITLE = 'Middlegame review'

/** Grades the card and remembers the position, so the next review shows another. */
function record(item: ReviewItem, grade: Grade) {
  middlegameCardsStore.set((cards) => reviewCard(cards, item.card, grade, Date.now()))
  seenPositionsStore.set((seen) => addSeen(seen, [reviewItemId(item)]))
}

/**
 * `/courses/:courseId/motif-review`: one fresh position for each due card, mixed, and never named,
 * because the name of the motif would give the answer away.
 */
export function MotifReviewPage() {
  const { courseId = '' } = useParams()
  const course = findCourse(courseId)
  const sets = use(loadPuzzleSets())
  const pool = use(loadIdeaExercises())
  // The queue is fixed when the page opens; cards graded now come back in a later review.
  const [queue] = useState<ReviewItem[]>(() =>
    reviewQueue(
      dueCards(middlegameCardsStore.get(), Date.now()),
      sets,
      pool,
      new Set(seenPositionsStore.get()),
      defaultRng,
    ),
  )
  const [results, setResults] = useState<readonly boolean[]>([])
  if (!course) return <Navigate to="/courses" replace />
  const back = { to: coursePath(course.id), label: course.title }

  if (queue.length === 0)
    return (
      <div className={styles.page}>
        <header className={styles.intro}>
          <h1 className={styles.title}>middlegame review</h1>
          <p className={styles.lead}>Nothing is due. Ideas you miss in practice come back here.</p>
          <ButtonLink to={back.to}>Back to the course</ButtonLink>
        </header>
      </div>
    )

  const item = queue[results.length]
  const done = (good: boolean) => setResults((previous) => [...previous, good])
  if (!item)
    return (
      <PracticeSummary
        score={`${results.filter(Boolean).length} of ${queue.length} right`}
        lines={queue.map((entry, index) => ({
          id: reviewItemId(entry),
          text: `Position ${index + 1}: ${results[index] ? 'right' : 'missed'}`,
          good: results[index] === true,
        }))}
        back={back}
      />
    )

  const progress = `Position ${results.length + 1} of ${queue.length}`
  const nextLabel = results.length + 1 === queue.length ? 'See the results' : 'Next position'
  return item.kind === 'puzzle' ? (
    <PuzzleStep
      key={reviewItemId(item)}
      puzzle={item.puzzle}
      title={TITLE}
      back={back}
      progress={progress}
      nextLabel={nextLabel}
      onDone={(solved) => {
        record(item, solved ? 'good' : 'again')
        done(solved)
      }}
    />
  ) : (
    <ExerciseStep
      key={reviewItemId(item)}
      exercise={item.exercise}
      back={back}
      progress={progress}
      nextLabel={nextLabel}
      onAnswer={(outcome) => record(item, reviewGrade(outcome))}
      onDone={done}
    />
  )
}

interface ExerciseStepProps {
  exercise: IdeaExercise
  back: { to: string; label: string }
  progress: string
  nextLabel: string
  onAnswer: (outcome: 'right' | 'playable' | 'miss') => void
  onDone: (good: boolean) => void
}

function ExerciseStep({ exercise, back, progress, nextLabel, onAnswer, onDone }: ExerciseStepProps) {
  const [queue] = useState(() => [exercise])
  const run = useIdeaRun(queue, { onAnswer: ({ outcome }) => onAnswer(outcome) })
  const finished = run.phase.kind === 'finished'
  const good = run.answers[0]?.outcome !== 'miss'
  useEffect(() => {
    if (finished) onDone(good)
  }, [finished, good, onDone])
  return (
    <ScoredExerciseScreen
      run={run}
      title={TITLE}
      back={back}
      prompt="Scan both sides, then find the best move."
      coachIdle="No clues this time. What’s going on here?"
      coachHinted="I’ve lit up the piece to move. Now find where it goes."
      progress={progress}
      nextLabel={nextLabel}
      summary={null}
    />
  )
}
