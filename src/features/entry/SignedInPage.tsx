import { useSyncExternalStore } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { useCloudStatus } from '@/features/cloud/cloudSync'
import { syncStateStore } from '@/features/cloud/persistence'
import { useAccount } from '@/features/community/accountStore'
import { ACCOUNT_PATH } from '@/features/community/paths'
import { welcomeReturn } from '@/features/onboarding/signInReturn'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { askedPage } from './askedPage'

/**
 * Back from signing in at the gate: waits for the account's save, then goes on to the page that was asked for. The
 * address keeps the result meanwhile, since bringing the save to this device reloads the page.
 */
export function SignedInPage() {
  const [params] = useSearchParams()
  const account = useAccount(activeProfile(useProfiles()).id)
  const cloud = useCloudStatus()
  const sync = useSyncExternalStore(syncStateStore.subscribe, syncStateStore.get, syncStateStore.get)
  const back = welcomeReturn({
    result: params.get('account'),
    provider: params.get('with'),
    account,
    cloud,
    linked: account.phase === 'signed-in' && sync.accountId === account.account.id,
    welcomePending: false,
  })

  if (back.kind === 'waiting') return <p role="status">Bringing your progress…</p>
  if (back.kind === 'account') return <Navigate to={ACCOUNT_PATH} replace />
  return (
    <Navigate
      to={askedPage()}
      replace
      state={back.kind === 'notice' ? { signInNotice: back.text } : undefined}
    />
  )
}
