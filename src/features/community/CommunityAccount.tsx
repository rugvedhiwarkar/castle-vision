import { useEffect, useState } from 'react'
import { LogIn, LogOut, Trash2 } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import {
  deleteCommunityAccount,
  fetchAccount,
  signInMessage,
  signInUrl,
  signOutAccount,
  type AccountState,
} from './account'
import { PRIVACY_PATH } from './paths'
import styles from './CommunityAccount.module.css'

/**
 * The profile's community account: sign in with Discord, sign out, or delete the account. Only for
 * the community; everything else in the app works without it (docs/plans/community-and-coach.md).
 */
export function CommunityAccount({ profileId }: { profileId: string }) {
  const [state, setState] = useState<AccountState>({ phase: 'loading' })
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  // Discord's answer arrives once, in the address; kept here, so a reload does not repeat it.
  const [result] = useState(() => params.get('community'))
  const message = signInMessage(result, state)

  useEffect(() => {
    if (!params.has('community')) return
    const rest = new URLSearchParams(params)
    rest.delete('community')
    setParams(rest, { replace: true })
  }, [params, setParams])

  useEffect(() => {
    const controller = new AbortController()
    fetchAccount(profileId, { signal: controller.signal }).then(setState, () => {
      // Aborted: the page or the profile changed.
    })
    return () => controller.abort()
  }, [profileId])

  const act = async (action: () => Promise<void>) => {
    setBusy(true)
    setProblem(null)
    try {
      await action()
      setState({ phase: 'signed-out' })
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  return (
    <section className={styles.card} aria-labelledby="community-title" id="community">
      <h2 id="community-title" className={styles.title}>
        Community
      </h2>
      {message && (
        <p className={styles.result} role="status">
          {message}
        </p>
      )}

      {state.phase === 'loading' && <p className={styles.note}>Checking…</p>}

      {state.phase === 'unavailable' && (
        <p className={styles.note}>
          The community lives on the online app, so it is not available here. Everything else works as usual.
        </p>
      )}

      {state.phase === 'signed-out' && (
        <>
          <p className={styles.note}>
            Sign in to play friends, share games and join clubs as they arrive. Training never needs an
            account.
          </p>
          <div className={styles.row}>
            <a className={styles.discord} href={signInUrl(profileId)}>
              <LogIn size={16} aria-hidden="true" />
              Sign in with Discord
            </a>
          </div>
          <p className={styles.small}>
            Discord tells Castle Vision only your name and avatar. You need to be 13 or older, Discord’s own
            rule. What we keep, and how to delete it: <Link to={PRIVACY_PATH}>privacy</Link>.
          </p>
        </>
      )}

      {state.phase === 'signed-in' && (
        <>
          <div className={styles.account}>
            <img className={styles.avatar} src={state.account.avatarUrl} alt="" width={40} height={40} />
            <span>
              Signed in with Discord as <strong>{state.account.name}</strong>
            </span>
          </div>
          <div className={styles.row}>
            <Button onClick={() => void act(() => signOutAccount(profileId))} disabled={busy}>
              <LogOut size={16} aria-hidden="true" />
              Sign out
            </Button>
            {confirming ? (
              <Button
                className={styles.danger}
                onClick={() => void act(() => deleteCommunityAccount(profileId))}
                disabled={busy}
              >
                <Trash2 size={16} aria-hidden="true" />
                Delete for good
              </Button>
            ) : (
              <Button onClick={() => setConfirming(true)} disabled={busy}>
                <Trash2 size={16} aria-hidden="true" />
                Delete my community account
              </Button>
            )}
          </div>
          <p className={styles.small}>
            Deleting removes everything the community keeps about you. Your training stays on this device.{' '}
            <Link to={PRIVACY_PATH}>Privacy</Link>
          </p>
        </>
      )}

      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </section>
  )
}
