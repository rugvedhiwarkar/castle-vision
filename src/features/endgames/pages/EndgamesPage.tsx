import { useSearchParams } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { PracticeDetails } from '@/features/exercises/PracticeDetails'
import { PracticePicker } from '@/features/exercises/PracticePicker'
import { findCourse } from '@/features/openings/courses'
import { repertoireFor } from '@/features/openings/repertoire'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { endingById, goalText } from '../catalogue'
import { conceptCardsStore, dueEndings } from '../drills/cards'
import { drillsPath, ENDGAME_REVIEW_PATH, endingPath, endingPracticePath } from '../paths'
import { endgameResultsStore, practiceStatus } from '../persistence'
import { ENDING_GROUPS, endingExample, endingSide, endingToContinue } from '../practice'

const COURSE = findCourse('endgame-fundamentals')

/** `/endgames?ending=`: every ending, the chosen one on the board, and its drills and play-out beside it. */
export function EndgamesPage() {
  const [params] = useSearchParams()
  const [results] = usePersistentState(endgameResultsStore)
  const [cards] = usePersistentState(conceptCardsStore)
  const due = dueEndings(cards, useWallClock()).length

  const solved = (id: string) => practiceStatus(results[id]) === 'done'
  const ending = endingById(params.get('ending') ?? '') ?? endingToContinue(solved)
  if (!ending) return null

  return (
    <BoardLayout
      label="Ending board"
      order={['left', 'board', 'right']}
      phone="picture"
      fill
      left={{
        label: 'Endings',
        content: (
          <PracticePicker
            title="Endgames"
            itemsLabel="Endings"
            review={{ due, to: ENDGAME_REVIEW_PATH }}
            items={ENDING_GROUPS.map((group) => ({
              title: group.title,
              done: group.endings.filter(({ id }) => solved(id)).length,
              rows: group.endings.map(({ id, title }) => ({
                id,
                title,
                status: practiceStatus(results[id]),
                to: endingPracticePath(id),
              })),
            }))}
            currentId={ending.id}
          />
        ),
      }}
      right={{
        label: 'Ending',
        content: (
          <>
            <PracticeDetails
              part={ENDING_GROUPS.find((group) => group.endings.includes(ending))?.title ?? ''}
              title={ending.title}
              summary={ending.summary}
              note={goalText(ending.goal)}
              results={results[ending.id]}
            />
            <ActionBar label="Practice" start={<ButtonLink to={endingPath(ending.id)}>Play</ButtonLink>}>
              <ButtonLink to={drillsPath(ending.id)} variant="primary">
                Drills
              </ButtonLink>
            </ActionBar>
          </>
        ),
      }}
    >
      <Chessboard
        resizable
        fen={COURSE && endingExample(ending, COURSE, repertoireFor(COURSE).chapters)}
        orientation={endingSide(ending)}
        label={`${ending.title}: an example`}
      />
    </BoardLayout>
  )
}
