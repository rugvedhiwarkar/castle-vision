import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { usePersistentState } from '@/hooks/usePersistentState'
import { onboardingStore } from './persistence'

/** Whether Home still has the player's level to ask for. */
export function useLevelAsked(): boolean {
  const profile = activeProfile(useProfiles())
  const [onboarding] = usePersistentState(onboardingStore)
  return profile.level === null && onboarding.status !== 'pending' && !onboarding.levelCardDismissed
}
