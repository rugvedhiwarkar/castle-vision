import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { BasicsTest } from '@/features/basics/pages/BasicsTest'
import { MiddlegameTest } from '@/features/middlegame/pages/MiddlegameTest'
import { findCourse } from '@/features/openings/courses'
import { RepertoireTest } from '@/features/openings/pages/RepertoireTest'
import { PrinciplesTest } from '@/features/principles/pages/PrinciplesTest'
import { ENDINGS, type Ending } from '../catalogue'
import { afterPractice, conceptCardsStore } from '../drills/cards'
import { isCorrect } from '../drills/drills'
import { DrillScreen } from '../drills/DrillScreen'
import { DrillSummary } from '../drills/DrillSummary'
import { recordTest, testKey, testQueue, testResultsStore } from '../drills/tests'
import { useDrillRun, type DrillAnswer } from '../drills/useDrillRun'

/** `/courses/:courseId/test/:chapterId`: a course's test chapter, positions mixed from its endings or rules. */
export function TestPage() {
  const { courseId = '', chapterId = '' } = useParams()
  const course = findCourse(courseId)
  const chapter = course?.chapters.find((candidate) => candidate.id === chapterId)
  const [attempt, setAttempt] = useState(0)
  if (!course || !chapter?.test) return <Navigate to="/courses" replace />
  if (chapter.test.chapters)
    return (
      <RepertoireTest
        key={attempt}
        course={course}
        title={chapter.title}
        resultKey={testKey(course.id, chapter.id)}
        chapters={chapter.test.chapters}
        positions={chapter.test.positions}
        again={() => setAttempt((n) => n + 1)}
      />
    )
  if (chapter.test.basics)
    return (
      <BasicsTest
        key={attempt}
        course={course}
        title={chapter.title}
        resultKey={testKey(course.id, chapter.id)}
        sets={chapter.test.basics}
        positions={chapter.test.positions}
        again={() => setAttempt((n) => n + 1)}
      />
    )
  if (chapter.test.sets)
    return (
      <MiddlegameTest
        key={attempt}
        course={course}
        title={chapter.title}
        resultKey={testKey(course.id, chapter.id)}
        sets={chapter.test.sets}
        positions={chapter.test.positions}
        again={() => setAttempt((n) => n + 1)}
      />
    )
  if (chapter.test.rules)
    return (
      <PrinciplesTest
        key={attempt}
        course={course}
        title={chapter.title}
        resultKey={testKey(course.id, chapter.id)}
        rules={chapter.test.rules}
        positions={chapter.test.positions}
        again={() => setAttempt((n) => n + 1)}
      />
    )
  const endings = (chapter.test.endings ?? []).flatMap((id) => ENDINGS.filter((ending) => ending.id === id))
  return (
    <TestRun
      key={attempt}
      title={chapter.title}
      resultKey={testKey(course.id, chapter.id)}
      endings={endings}
      positions={chapter.test.positions}
      again={() => setAttempt((n) => n + 1)}
    />
  )
}

interface TestRunProps {
  title: string
  resultKey: string
  endings: readonly Ending[]
  positions: number
  again: () => void
}

function TestRun({ title, resultKey, endings, positions, again }: TestRunProps) {
  const [queue] = useState(() => testQueue(endings, positions, Math.random))
  const run = useDrillRun(queue, { onFinish: (answers) => record(resultKey, answers) })
  return (
    <DrillScreen
      run={run}
      title={title}
      summary={<DrillSummary answers={run.answers} again={{ label: 'Take it again', onClick: again }} />}
    />
  )
}

/** Keeps the score and lapses the card of every ending the test caught out. */
function record(resultKey: string, answers: readonly DrillAnswer[]) {
  const right = answers.filter(({ verdict }) => isCorrect(verdict)).length
  testResultsStore.set((results) => recordTest(results, resultKey, right, answers.length))
  const missed = new Set(answers.filter(({ verdict }) => !isCorrect(verdict)).map(({ ending }) => ending.id))
  const now = Date.now()
  conceptCardsStore.set((cards) => [...missed].reduce((all, id) => afterPractice(all, id, true, now), cards))
}
