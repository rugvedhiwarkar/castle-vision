import { use, useState } from 'react'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { dueCards, reviewCard } from '@/features/cards/conceptCards'
import styles from '@/features/endgames/pages/EndgamesPage.module.css'
import { defaultRng } from '@/lib/random'
import { isPrincipleId } from '../catalogue'
import { ExerciseScreen } from '../components/ExerciseScreen'
import { ExerciseSummary } from '../components/ExerciseSummary'
import { loadExercises, ruleExercises, type Exercise } from '../exercises'
import { OPENING_PRACTICE_PATH } from '../paths'
import { principleCardsStore, reviewGrade } from '../persistence'
import { useExerciseRun, type ExerciseAnswer } from '../useExerciseRun'

const BACK = { to: OPENING_PRACTICE_PATH, label: 'Opening practice' }

function recordAnswer({ exercise, outcome }: ExerciseAnswer) {
  const [rule] = exercise.principles
  if (rule) principleCardsStore.set((cards) => reviewCard(cards, rule, reviewGrade(outcome), Date.now()))
}

/** `/opening-practice/review`: one fresh exercise for each rule whose card is due. */
export function ReviewPage() {
  const pool = use(loadExercises())
  // The queue is fixed when the page opens; cards graded now come back in a later review.
  const [queue] = useState<Exercise[]>(() =>
    dueCards(principleCardsStore.get(), Date.now()).flatMap((rule) => {
      if (!isPrincipleId(rule)) return []
      const fresh = ruleExercises(pool, rule, defaultRng).find((exercise) => exercise.principles[0] === rule)
      return fresh ? [fresh] : []
    }),
  )
  if (queue.length === 0) {
    return (
      <div className={styles.page}>
        <header className={styles.intro}>
          <h1 className={styles.title}>opening review</h1>
          <p className={styles.lead}>
            Nothing is due. Rules you miss in exercises or play-outs come back here.
          </p>
          <ButtonLink to={OPENING_PRACTICE_PATH}>Back to opening practice</ButtonLink>
        </header>
      </div>
    )
  }
  return <Review queue={queue} />
}

function Review({ queue }: { queue: readonly Exercise[] }) {
  const run = useExerciseRun(queue, { onAnswer: recordAnswer })
  return (
    <ExerciseScreen
      run={run}
      title="Opening review"
      back={BACK}
      summary={<ExerciseSummary answers={run.answers} back={BACK} />}
    />
  )
}
