import { PracticeSummary } from '@/features/middlegame/components/PracticeSummary'
import { rightCount } from '../practice'
import type { BasicsAnswer } from '../run'

interface BasicsSummaryProps {
  answers: readonly BasicsAnswer[]
  back: { to: string; label: string }
  again?: { label: string; onClick: () => void }
  next?: { to: string; label: string }
}

const WORDS = { right: 'right', playable: 'done, in more moves than needed', miss: 'missed' } as const

/** The end of a session: the score, and each exercise in a word. */
export function BasicsSummary({ answers, back, again, next }: BasicsSummaryProps) {
  return (
    <PracticeSummary
      score={`${rightCount(answers)} of ${answers.length} right`}
      lines={answers.map(({ exercise, outcome }) => ({
        id: exercise.id,
        text: `${exercise.prompt} ${WORDS[outcome]}`,
        good: outcome !== 'miss',
      }))}
      back={back}
      again={again}
      next={next}
    />
  )
}
