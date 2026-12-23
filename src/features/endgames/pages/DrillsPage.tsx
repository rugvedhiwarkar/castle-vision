import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { endingById, type Ending } from '../catalogue'
import { afterPractice, conceptCardsStore } from '../drills/cards'
import { isCorrect } from '../drills/drills'
import { DrillScreen } from '../drills/DrillScreen'
import { DrillSummary } from '../drills/DrillSummary'
import { useDrillRun, type DrillAnswer } from '../drills/useDrillRun'
import { ENDGAMES_PATH, endingPracticePath } from '../paths'

/** Positions per drill session (the plan asks for 8–15). */
export const DRILLS_PER_SESSION = 10

/** `/endgames/:endingId/drills`: ten positions of one ending, one move each. */
export function DrillsPage() {
  const { endingId = '' } = useParams()
  const ending = endingById(endingId)
  const [session, setSession] = useState(0)
  if (!ending) return <Navigate to={ENDGAMES_PATH} replace />
  return (
    <DrillSession key={`${ending.id}:${session}`} ending={ending} again={() => setSession((n) => n + 1)} />
  )
}

/** A missed drill lapses the ending's card once per session, so the review brings it back. */
function recordSession(ending: Ending, answers: readonly DrillAnswer[]) {
  const missed = answers.some(({ verdict }) => !isCorrect(verdict))
  conceptCardsStore.set((cards) => afterPractice(cards, ending.id, missed, Date.now()))
}

function DrillSession({ ending, again }: { ending: Ending; again: () => void }) {
  const [queue] = useState(() => Array.from({ length: DRILLS_PER_SESSION }, () => ending))
  const run = useDrillRun(queue, { onFinish: (answers) => recordSession(ending, answers) })
  const backTo = endingPracticePath(ending.id)
  return (
    <DrillScreen
      run={run}
      backTo={backTo}
      title={`${ending.title} drills`}
      summary={
        <DrillSummary
          answers={run.answers}
          backTo={backTo}
          again={{ label: 'Another ten', onClick: again }}
        />
      }
    />
  )
}
