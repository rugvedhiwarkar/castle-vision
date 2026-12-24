import { use, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { testKey, testResultsStore } from '@/features/endgames/drills/tests'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { ChapterDetails } from '../components/ChapterDetails'
import { CourseInfo } from '../components/CourseInfo'
import { CourseOutline } from '../components/CourseOutline'
import { chapterSide, type Course } from '../course'
import { findCourse } from '../courses'
import { loadOpeningNames } from '../openingNames'
import { chapterToContinue } from '../outline'
import { courseChapterPath } from '../paths'
import { memoryStore } from '../persistence'
import { repertoireFor } from '../repertoire'
import { useCourseOutline } from '../useCourseOutline'

export function CoursePage() {
  const { courseId = '' } = useParams()
  const course = findCourse(courseId)
  return course ? <CourseView key={course.id} course={course} /> : null
}

/** A course: its chapters, the chosen one on the board, and its lesson or the course's own information beside it. */
function CourseView({ course }: { course: Course }) {
  const [params, setParams] = useSearchParams()
  const names = use(loadOpeningNames())
  const [memory] = usePersistentState(memoryStore)
  const [tests] = usePersistentState(testResultsStore)
  const now = useWallClock()
  const outline = useCourseOutline(course)
  const [line, setLine] = useState<{ chapterId: string; id: string } | null>(null)

  const asked = params.get('chapter')
  const entry = outline.chapters.find(({ chapter }) => chapter.id === asked) ?? chapterToContinue(outline)
  if (!entry) return null

  const { chapter } = entry
  const repertoire = repertoireFor(course)
  const compiled = repertoire.chapters.find((candidate) => candidate.chapter.id === chapter.id)
  const selected =
    line?.chapterId === chapter.id ? compiled?.lines.find((candidate) => candidate.id === line.id) : undefined
  const shown = selected?.moves.at(-1) ?? compiled?.trunk.at(-1)
  // In the address, so that choosing a chapter closes it.
  const infoOpen = params.has('info')
  const toggleInfo = () =>
    setParams(infoOpen ? { chapter: chapter.id } : { chapter: chapter.id, info: '' }, {
      replace: true,
      preventScrollReset: true,
    })

  return (
    <BoardLayout
      label="Chapter board"
      order={['left', 'board', 'right']}
      phone="picture"
      fill
      left={{
        label: 'Course',
        content: (
          <CourseOutline
            course={course}
            outline={outline}
            currentId={chapter.id}
            linkTo={(choice) => courseChapterPath(course.id, choice.chapter.id)}
            home={{ infoOpen, onToggleInfo: toggleInfo }}
          />
        ),
      }}
      right={{
        label: 'Chapter',
        content: (
          <ChapterDetails
            key={chapter.id}
            course={course}
            entry={entry}
            compiled={compiled}
            result={tests[testKey(course.id, chapter.id)]}
            names={names}
            memory={memory}
            now={now}
            selected={selected}
            info={
              infoOpen && (
                <CourseInfo
                  course={course}
                  chapters={repertoire.chapters}
                  memory={memory}
                  now={now}
                  onClose={toggleInfo}
                />
              )
            }
            onSelectLine={(id) => setLine(id === null ? null : { chapterId: chapter.id, id })}
          />
        ),
      }}
    >
      <Chessboard
        resizable
        // Example positions share no moves: the board then shows where the first one starts.
        fen={shown?.fenAfter ?? compiled?.lines[0]?.moves[0]?.fenBefore}
        orientation={chapterSide(course, chapter)}
        lastMove={shown ? [shown.uci.from, shown.uci.to] : null}
        label={`${chapter.title}: ${selected ? 'end of the selected line' : 'where the lines branch'}`}
      />
    </BoardLayout>
  )
}
