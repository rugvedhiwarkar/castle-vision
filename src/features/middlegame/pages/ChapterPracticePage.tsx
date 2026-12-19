import { use, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { ScoredExerciseScreen } from '@/features/exercises/ScoredExerciseScreen'
import type { CourseChapter } from '@/features/openings/course'
import { findCourse } from '@/features/openings/courses'
import { coursePath } from '@/features/openings/paths'
import { themeTrainerPath } from '@/features/tactics/themeQuery'
import { PracticeSummary } from '../components/PracticeSummary'
import { PuzzleStep } from '../components/PuzzleStep'
import { chapterIdeaExercises, loadIdeaExercises } from '../exercises'
import { motifById, type MotifId } from '../motifs'
import { recordPractice } from '../persistence'
import { loadPuzzleSets, motifPuzzles } from '../puzzleSets'
import { middlegameRule } from '../rules'
import { useIdeaRun, type IdeaAnswer } from '../useIdeaRun'

interface Back {
  to: string
  label: string
}

/** `/courses/:courseId/practice/:chapterId`: a chapter's exercises or puzzles, easy to hard. */
export function ChapterPracticePage() {
  const { courseId = '', chapterId = '' } = useParams()
  const course = findCourse(courseId)
  const chapter = course?.chapters.find((candidate) => candidate.id === chapterId)
  const [session, setSession] = useState(0)
  const practice = chapter?.middlegame
  if (!course || !chapter || !practice) return <Navigate to="/courses" replace />
  const back = { to: coursePath(course.id), label: course.title }
  const again = () => setSession((n) => n + 1)
  if (practice.puzzles)
    return (
      <PuzzlePractice key={session} motifs={practice.puzzles} chapter={chapter} back={back} again={again} />
    )
  if (practice.exercises)
    return (
      <ExercisePractice key={session} sets={practice.exercises} chapter={chapter} back={back} again={again} />
    )
  return <Navigate to={back.to} replace />
}

interface PracticeProps {
  chapter: CourseChapter
  back: Back
  again: () => void
}

function PuzzlePractice({ motifs, chapter, back, again }: PracticeProps & { motifs: readonly MotifId[] }) {
  const sets = use(loadPuzzleSets())
  const [queue] = useState(() => motifPuzzles(sets, motifs))
  const [results, setResults] = useState<readonly boolean[]>([])
  const puzzle = queue[results.length]?.puzzle

  const done = (solved: boolean) => {
    const next = [...results, solved]
    setResults(next)
    if (next.length === queue.length)
      recordPractice(
        queue.flatMap(({ motif }, index) => (next[index] ? [] : [motif])),
        queue.map((entry) => entry.puzzle.id),
        Date.now(),
      )
  }

  if (puzzle)
    return (
      <PuzzleStep
        key={puzzle.id}
        puzzle={puzzle}
        title={`${chapter.title}: puzzles`}
        back={back}
        progress={`Puzzle ${results.length + 1} of ${queue.length}`}
        nextLabel={results.length + 1 === queue.length ? 'See the results' : 'Next puzzle'}
        onDone={done}
      />
    )
  return (
    <PracticeSummary
      score={`${results.filter(Boolean).length} of ${queue.length} solved`}
      lines={queue.map(({ puzzle: { id, rating } }, index) => ({
        id,
        text: `Rated ${rating}: ${results[index] ? 'solved' : 'missed'}`,
        good: results[index] === true,
      }))}
      back={back}
      again={{ label: 'Try them again', onClick: again }}
      next={{
        to: themeTrainerPath({ themes: motifs.flatMap((motif) => motifById(motif).themes), match: 'any' }),
        label: 'Practise more',
      }}
    />
  )
}

const WORDS = { right: 'right', playable: 'playable', miss: 'missed' } as const

function record(answers: readonly IdeaAnswer[]) {
  recordPractice(
    answers.flatMap(({ exercise, outcome }) => (outcome === 'miss' ? [exercise.card] : [])),
    answers.map(({ exercise }) => exercise.id),
    Date.now(),
  )
}

function ExercisePractice({ sets, chapter, back, again }: PracticeProps & { sets: readonly string[] }) {
  const pool = use(loadIdeaExercises())
  const [queue] = useState(() => chapterIdeaExercises(pool, sets))
  const run = useIdeaRun(queue, { onFinish: record })
  const [rule] = chapter.middlegame?.rules ?? []
  const right = run.answers.filter(({ outcome }) => outcome === 'right').length
  const playable = run.answers.filter(({ outcome }) => outcome === 'playable').length
  return (
    <ScoredExerciseScreen
      run={run}
      title={`${chapter.title}: exercises`}
      back={back}
      prompt={run.prompt}
      goal={rule ? middlegameRule(rule).rule : null}
      coachIdle="Take your time. Look at both sides before you touch a piece."
      coachHinted="I’ve lit up the piece to move. Now find where it goes."
      summary={
        <PracticeSummary
          score={`${right} of ${run.answers.length} right${playable > 0 ? `, ${playable} playable` : ''}`}
          lines={run.answers.map(({ exercise, outcome }) => ({
            id: exercise.id,
            text: `Position ${run.answers.findIndex((answer) => answer.exercise === exercise) + 1}: ${WORDS[outcome]}`,
            good: outcome !== 'miss',
          }))}
          back={back}
          again={{ label: 'Try them again', onClick: again }}
        />
      }
    />
  )
}
