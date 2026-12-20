import { useEffect, useState } from 'react'
import { LogIn, LogOut, Plus, Trash2, X } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import {
  addableProviders,
  deleteAccount,
  PROVIDER_NAMES,
  removeSignInMethod,
  signInMessage,
  signInUrl,
  signOutAccount,
  type Account,
  type AccountState,
  type Provider,
} from './account'
import { accountStore, useAccount } from './accountStore'
import { ACCOUNT_HASH, PRIVACY_PATH } from './paths'
import styles from './AccountCard.module.css'

/** The sign-in result's address parameters, read once and then removed so a reload does not repeat them. */
const RESULT_PARAMS = ['account', 'with'] as const

/**
 * The profile's Castle Vision account: sign in with Discord, Google or Lichess, add or remove ways to sign in, sign
 * out, or delete the account. Everything else in the app works without it (docs/plans/accounts-and-cloud-save.md).
 */
export function AccountCard({ profileId }: { profileId: string }) {
  const state = useAccount(profileId)
  const [choosing, setChoosing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  const [result] = useState(() => ({ result: params.get('account'), provider: params.get('with') }))
  const message = signInMessage(result.result, result.provider, state)

  useEffect(() => {
    if (!RESULT_PARAMS.some((name) => params.has(name))) return
    const rest = new URLSearchParams(params)
    for (const name of RESULT_PARAMS) rest.delete(name)
    setParams(rest, { replace: true })
  }, [params, setParams])

  // The top bar's Sign in leads here: the card shows the ways to sign in and comes into view, each time it is followed.
  const location = useLocation()
  const sentHere = location.hash === ACCOUNT_HASH
  const ready = state.phase !== 'loading'
  useEffect(() => {
    if (ready && location.hash === ACCOUNT_HASH) {
      document.getElementById('account')?.scrollIntoView({ block: 'center' })
    }
  }, [location, ready])

  /** Runs a request, showing its error if it fails, and the state it leads to if it works. */
  const act = async (action: () => Promise<AccountState>) => {
    setBusy(true)
    setProblem(null)
    try {
      accountStore.set(profileId, await action())
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={styles.card} aria-labelledby="account-title" id="account">
      <h2 id="account-title" className={styles.title}>
        Account
      </h2>
      {message && (
        <p className={styles.result} role="status">
          {message}
        </p>
      )}

      {state.phase === 'loading' && <p className={styles.note}>Checking…</p>}

      {state.phase === 'unavailable' && (
        <p className={styles.note}>
          Accounts live on the online app, so they are not available here. Everything else works as usual.
        </p>
      )}

      {state.phase === 'signed-out' && (
        <SignedOut
          profileId={profileId}
          providers={state.providers}
          choosing={choosing || sentHere}
          onChoose={() => setChoosing(true)}
        />
      )}

      {state.phase === 'signed-in' && (
        <SignedIn
          profileId={profileId}
          account={state.account}
          providers={state.providers}
          busy={busy}
          onRemove={(provider) =>
            void act(async () => ({
              ...state,
              account: await removeSignInMethod(profileId, provider),
            }))
          }
          onSignOut={() =>
            void act(async () => {
              await signOutAccount(profileId)
              return { phase: 'signed-out', providers: state.providers }
            })
          }
          onDelete={() =>
            void act(async () => {
              await deleteAccount(profileId)
              return { phase: 'signed-out', providers: state.providers }
            })
          }
        />
      )}

      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </section>
  )
}

interface SignedOutProps {
  profileId: string
  providers: readonly Provider[]
  choosing: boolean
  onChoose: () => void
}

function SignedOut({ profileId, providers, choosing, onChoose }: SignedOutProps) {
  return (
    <>
      <p className={styles.note}>
        Sign in to join the community as it grows. Training never needs an account.
      </p>
      {choosing ? (
        <div className={styles.row} role="group" aria-label="Sign in with">
          {providers.map((provider) => (
            <ButtonLink key={provider} to={signInUrl(provider, profileId)} reloadDocument>
              <LogIn size={16} aria-hidden="true" />
              {PROVIDER_NAMES[provider]}
            </ButtonLink>
          ))}
        </div>
      ) : (
        <div className={styles.row}>
          <Button variant="primary" onClick={onChoose}>
            <LogIn size={16} aria-hidden="true" />
            Sign in
          </Button>
        </div>
      )}
      <p className={styles.small}>
        Castle Vision learns only the name and picture you use there (on Lichess, your username). You need to
        be 13 or older. What we keep, and how to delete it: <Link to={PRIVACY_PATH}>privacy</Link>.
      </p>
    </>
  )
}

interface SignedInProps {
  profileId: string
  account: Account
  providers: readonly Provider[]
  busy: boolean
  onRemove: (provider: Provider) => void
  onSignOut: () => void
  onDelete: () => void
}

function SignedIn({ profileId, account, providers, busy, onRemove, onSignOut, onDelete }: SignedInProps) {
  const [confirming, setConfirming] = useState(false)
  const addable = addableProviders(account, providers)
  const removable = account.identities.length > 1
  return (
    <>
      <div className={styles.account}>
        {account.avatarUrl ? (
          <img className={styles.avatar} src={account.avatarUrl} alt="" width={40} height={40} />
        ) : (
          <span className={styles.initial} aria-hidden="true">
            {[...account.name][0]?.toUpperCase()}
          </span>
        )}
        <span>
          Signed in as <strong>{account.name}</strong>
        </span>
      </div>

      <div className={styles.methods}>
        <h3 className={styles.subtitle}>Ways to sign in</h3>
        <ul className={styles.list}>
          {account.identities.map((identity) => (
            <li key={identity.provider} className={styles.method}>
              <span>
                {PROVIDER_NAMES[identity.provider]}
                <span className={styles.muted}> · {identity.name}</span>
              </span>
              {removable && (
                <Button
                  className={styles.remove}
                  onClick={() => onRemove(identity.provider)}
                  disabled={busy}
                  aria-label={`Remove ${PROVIDER_NAMES[identity.provider]} as a way to sign in`}
                >
                  <X size={14} aria-hidden="true" />
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
        {addable.length > 0 && (
          <div className={styles.row} role="group" aria-label="Add another way to sign in">
            {addable.map((provider) => (
              <ButtonLink key={provider} to={signInUrl(provider, profileId, { link: true })} reloadDocument>
                <Plus size={16} aria-hidden="true" />
                Add {PROVIDER_NAMES[provider]}
              </ButtonLink>
            ))}
          </div>
        )}
      </div>

      <div className={styles.row}>
        <Button onClick={onSignOut} disabled={busy}>
          <LogOut size={16} aria-hidden="true" />
          Sign out
        </Button>
        {confirming ? (
          <Button className={styles.danger} onClick={onDelete} disabled={busy}>
            <Trash2 size={16} aria-hidden="true" />
            Delete for good
          </Button>
        ) : (
          <Button onClick={() => setConfirming(true)} disabled={busy}>
            <Trash2 size={16} aria-hidden="true" />
            Delete my account
          </Button>
        )}
      </div>
      <p className={styles.small}>
        Deleting removes everything Castle Vision keeps about your account. Your training stays on this
        device. <Link to={PRIVACY_PATH}>Privacy</Link>
      </p>
    </>
  )
}
