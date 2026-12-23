import { use, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { defaultRng } from '@/lib/random'
import { isPrincipleId, principleById, type PrincipleId } from '../catalogue'
import { ExerciseScreen } from '../components/ExerciseScreen'
import { ExerciseSummary } from '../components/ExerciseSummary'
import { loadExercises, ruleExercises, type ExercisePool } from '../exercises'
import { OPENING_PRACTICE_PATH, rulePlayoutPath, rulePracticePath } from '../paths'
import { recordSession } from '../persistence'
import { useExerciseRun } from '../useExerciseRun'

/** Exercises per practice session (the plan's chapters have 8–12). */
export const EXERCISES_PER_SESSION = 10

/** `/opening-practice/:rule/exercises`: fresh exercises about one rule, in random order. */
export function RuleExercisesPage() {
  const { rule = '' } = useParams()
  const pool = use(loadExercises())
  const [session, setSession] = useState(0)
  if (!isPrincipleId(rule)) return <Navigate to={OPENING_PRACTICE_PATH} replace />
  return <Session key={`${rule}:${session}`} rule={rule} pool={pool} again={() => setSession((n) => n + 1)} />
}

function Session({ rule, pool, again }: { rule: PrincipleId; pool: ExercisePool; again: () => void }) {
  const [queue] = useState(() => ruleExercises(pool, rule, defaultRng).slice(0, EXERCISES_PER_SESSION))
  const run = useExerciseRun(queue, { onFinish: (answers) => recordSession(answers, Date.now()) })
  const back = { to: rulePracticePath(rule), label: 'Opening Practice' }
  return (
    <ExerciseScreen
      run={run}
      title={principleById(rule).title}
      back={back}
      summary={
        <ExerciseSummary
          answers={run.answers}
          back={back}
          next={{ to: rulePlayoutPath(rule), label: 'Play it out' }}
          again={{ label: 'More positions', onClick: again }}
        />
      }
    />
  )
}
