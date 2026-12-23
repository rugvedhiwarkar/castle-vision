import { Cloud } from 'lucide-react'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { Nudge } from '@/components/ui/Nudge'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useAccount } from './accountStore'
import { ACCOUNT_PATH } from './paths'
import { showSignInNudge, signInNudgeStore } from './signInNudge'

/** Home's "Save your progress and train on any device", for a signed-out profile with progress to keep. */
export function SignInCard({ hasProgress, now }: { hasProgress: boolean; now: number }) {
  const profile = activeProfile(useProfiles())
  const account = useAccount(profile.id)
  const [{ dismissedAt }, setNudge] = usePersistentState(signInNudgeStore)
  if (!showSignInNudge({ account, hasProgress, dismissedAt, now })) return null

  return (
    <Nudge
      id="sign-in-card-title"
      icon={Cloud}
      title="Save your progress"
      lead="Sign in to keep your training safe in your account and carry on on any device."
      action={
        <ButtonLink to={ACCOUNT_PATH} variant="primary">
          Sign in
        </ButtonLink>
      }
      onDismiss={() => setNudge({ dismissedAt: Date.now() })}
    />
  )
}
