import { Cloud } from 'lucide-react'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { Nudge } from '@/components/ui/Nudge'
import { ACCOUNT_PATH } from '@/features/community/paths'
import { formatDate } from '@/lib/format'

/** Home's notice to players from before accounts were asked for: until when, and that nothing is lost. */
export function NoticeCard({ until }: { until: number }) {
  return (
    <Nudge
      id="sign-in-notice-title"
      icon={Cloud}
      title={`Sign in by ${formatDate(until)}`}
      lead="After that, courses, your games and the Training Plan need a free account. All your progress goes into it."
      action={
        <ButtonLink to={ACCOUNT_PATH} variant="primary">
          Sign in
        </ButtonLink>
      }
    />
  )
}
