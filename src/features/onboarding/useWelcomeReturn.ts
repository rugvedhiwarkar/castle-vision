import { useEffect, useState, useSyncExternalStore } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useCloudStatus } from '@/features/cloud/cloudSync'
import { syncStateStore } from '@/features/cloud/persistence'
import { useAccount } from '@/features/community/accountStore'
import { ACCOUNT_PATH } from '@/features/community/paths'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { usePersistentState } from '@/hooks/usePersistentState'
import { onboardingStore } from './persistence'
import { welcomeReturn, type WelcomeReturn } from './signInReturn'

/** The address parameters a sign-in comes back with; the welcome's own `from` stays. */
const RESULT_PARAMS = ['account', 'with'] as const

/**
 * The welcome's side of signing in from it: follows the account and its save until the outcome is settled, then goes
 * Home, hands over to the Account card, or lets the welcome go on with a notice above it.
 */
export function useWelcomeReturn(): { back: WelcomeReturn; notice: string | null } {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const profile = activeProfile(useProfiles())
  const account = useAccount(profile.id)
  const cloud = useCloudStatus()
  const sync = useSyncExternalStore(syncStateStore.subscribe, syncStateStore.get, syncStateStore.get)
  const [onboarding] = usePersistentState(onboardingStore)
  const [notice, setNotice] = useState<string | null>(null)

  const back = welcomeReturn({
    result: params.get('account'),
    provider: params.get('with'),
    account,
    cloud,
    linked: account.phase === 'signed-in' && sync.accountId === account.account.id,
    // Progress just combined with the account's is a save too, even where neither side finished the welcome.
    welcomePending: onboarding.status === 'pending' && !sync.joined,
  })
  const text = back.kind === 'notice' ? back.text : null
  // Kept once the address no longer says how the sign-in went.
  if (text !== null && text !== notice) setNotice(text)

  useEffect(() => {
    if (back.kind === 'home') void navigate('/', { replace: true })
    else if (back.kind === 'account') void navigate(ACCOUNT_PATH, { replace: true })
    else if (text !== null) {
      const rest = new URLSearchParams(params)
      for (const name of RESULT_PARAMS) rest.delete(name)
      setParams(rest, { replace: true })
    }
  }, [back.kind, text, navigate, params, setParams])

  return { back, notice }
}
