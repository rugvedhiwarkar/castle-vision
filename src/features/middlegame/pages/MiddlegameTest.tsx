import { use, useState } from 'react'
import { recordTest, testResultsStore } from '@/features/endgames/drills/tests'
import { ScoredExerciseScreen } from '@/features/exercises/ScoredExerciseScreen'
import type { Course } from '@/features/openings/course'
import { coursePath } from '@/features/openings/paths'
import { defaultRng } from '@/lib/random'
import { PracticeSummary } from '../components/PracticeSummary'
import { loadIdeaExercises, testIdeaExercises } from '../exercises'
import { recordPractice } from '../persistence'
import { useIdeaRun, type IdeaAnswer } from '../useIdeaRun'

interface MiddlegameTestProps {
  course: Course
  title: string
  resultKey: string
  sets: readonly string[]
  positions: number
  again: () => void
}

const WORDS = { right: 'right', playable: 'playable', miss: 'missed' } as const

/** Keeps the score; each idea the test caught out comes back for review. */
function record(resultKey: string, answers: readonly IdeaAnswer[]) {
  const right = answers.filter(({ outcome }) => outcome === 'right').length
  testResultsStore.set((results) => recordTest(results, resultKey, right, answers.length))
  recordPractice(
    answers.flatMap(({ exercise, outcome }) => (outcome === 'miss' ? [exercise.card] : [])),
    answers.map(({ exercise }) => exercise.id),
    Date.now(),
  )
}

/** A part's test: fresh positions, mixed, and with no clue about what each one is about. */
export function MiddlegameTest({ course, title, resultKey, sets, positions, again }: MiddlegameTestProps) {
  const pool = use(loadIdeaExercises())
  const [queue] = useState(() => testIdeaExercises(defaultRng, pool, sets, positions))
  const run = useIdeaRun(queue, { onFinish: (answers) => record(resultKey, answers) })
  const back = { to: coursePath(course.id), label: course.title }
  const right = run.answers.filter(({ outcome }) => outcome === 'right').length
  return (
    <ScoredExerciseScreen
      run={run}
      title={title}
      back={back}
      prompt="Scan both sides, then find the best move."
      coachIdle="No clues in a test. Use everything you’ve learnt."
      coachHinted="I’ve lit up the piece to move. Now find where it goes."
      summary={
        <PracticeSummary
          score={`${right} of ${run.answers.length} right`}
          lines={run.answers.map(({ exercise, outcome }, index) => ({
            id: exercise.id,
            text: `Position ${index + 1}: ${WORDS[outcome]}`,
            good: outcome !== 'miss',
          }))}
          back={back}
          again={{ label: 'Take it again', onClick: again }}
        />
      }
    />
  )
}
