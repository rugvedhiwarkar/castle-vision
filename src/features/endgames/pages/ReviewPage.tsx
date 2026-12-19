import { useState } from 'react'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { ENDINGS, type Ending } from '../catalogue'
import { conceptCardsStore, dueEndings, reviewCard, reviewGrade } from '../drills/cards'
import { DrillScreen } from '../drills/DrillScreen'
import { DrillSummary } from '../drills/DrillSummary'
import { useDrillRun, type DrillAnswer } from '../drills/useDrillRun'
import { ENDGAMES_PATH } from '../paths'
import styles from './EndgamesPage.module.css'

/** Grades the ending's card by the answer: a miss again, slower hard, right good. */
function recordAnswer({ ending, verdict }: DrillAnswer) {
  conceptCardsStore.set((cards) => reviewCard(cards, ending.id, reviewGrade(verdict), Date.now()))
}

/** `/endgames/review`: one fresh position for each ending whose card is due. */
export function ReviewPage() {
  // The queue is fixed when the page opens; cards graded now come back in a later review.
  const [queue] = useState<Ending[]>(() =>
    dueEndings(conceptCardsStore.get(), Date.now()).flatMap((id) =>
      ENDINGS.filter((ending) => ending.id === id),
    ),
  )
  if (queue.length === 0) {
    return (
      <div className={styles.page}>
        <header className={styles.intro}>
          <h1 className={styles.title}>endgame review</h1>
          <p className={styles.lead}>
            Nothing is due. Endings you miss in drills or play-outs come back here.
          </p>
          <ButtonLink to={ENDGAMES_PATH}>Back to endgames</ButtonLink>
        </header>
      </div>
    )
  }
  return <Review queue={queue} />
}

function Review({ queue }: { queue: readonly Ending[] }) {
  const run = useDrillRun(queue, { onAnswer: recordAnswer })
  return <DrillScreen run={run} title="Endgame review" summary={<DrillSummary answers={run.answers} />} />
}
