import { ActionBar } from '@/components/ui/ActionBar'
import { ButtonLink } from '@/components/ui/ButtonLink'
import type { EndingResults } from '@/features/endgames/persistence'
import { PracticeDetails } from '@/features/exercises/PracticeDetails'
import type { OpeningStartPosition } from '../openingStart'
import { ruleExercisesPath, rulePlayoutPath } from '../paths'
import type { PractisedRule } from '../practice'

interface RuleDetailsProps {
  rule: PractisedRule
  /** The part of the course it belongs to. */
  part: string
  /** The named opening its games start from, if it has one. */
  start: OpeningStartPosition | null
  results: EndingResults | undefined
  hasExercises: boolean
}

/** Right of the board on the Opening Practice page: the chosen rule and the ways to practise it. */
export function RuleDetails({
  rule: { principle, side },
  part,
  start,
  results,
  hasExercises,
}: RuleDetailsProps) {
  const exercises = (
    <ButtonLink to={ruleExercisesPath(principle.id)} variant="primary">
      Exercises
    </ButtonLink>
  )
  const play = (
    <ButtonLink to={rulePlayoutPath(principle.id, { side })} variant={hasExercises ? 'secondary' : 'primary'}>
      Play
    </ButtonLink>
  )
  return (
    <>
      <PracticeDetails
        part={part}
        title={principle.title}
        summary={principle.rule === `${principle.title}.` ? undefined : principle.rule}
        note={start && `Play starts from the ${start.name}, to move ${start.untilMove}.`}
        results={results}
      />
      <ActionBar
        label="Practice"
        start={
          <>
            {hasExercises && play}
            {/* The Advanced rules are played from a named opening, where Maia plays her own game. */}
            {principle.course === 'foundation' && (
              <ButtonLink
                to={rulePlayoutPath(principle.id, { side, ruleBreaker: true })}
                title="Maia breaks a rule on purpose, for you to punish"
              >
                Punish
              </ButtonLink>
            )}
          </>
        }
      >
        {hasExercises ? exercises : play}
      </ActionBar>
    </>
  )
}
