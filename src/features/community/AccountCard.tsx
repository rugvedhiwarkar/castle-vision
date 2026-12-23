import { useEffect, useState } from 'react'
import { HardDrive, LogOut, Settings2, Trash2 } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { Dialog } from '@/components/ui/Dialog'
import { CloudButton, CloudLine, CloudNotice, DownloadSave, KeptVersions } from '@/features/cloud/CloudSave'
import { cloudController, useCloudStatus } from '@/features/cloud/cloudSync'
import { savesToAccount } from '@/features/cloud/controller'
import { removeActiveProfile } from '@/features/profiles/actions'
import { cx } from '@/lib/cx'
import {
  deleteAccount,
  PROVIDER_NAMES,
  PROVIDERS,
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
import { countedSource, countSignInPress } from '@/features/usage/usage'
import styles from './AccountCard.module.css'

/** The sign-in result's address parameters, read once and then removed so a reload does not repeat them. */
const RESULT_PARAMS = ['account', 'with'] as const

/**
 * The profile's Castle Vision account: sign in with Discord, Google or Lichess, add or remove ways to sign in, sign
 * out, or delete the account. Everything else in the app works without it (docs/plans/accounts-and-cloud-save.md).
 */
export function AccountCard({ profileId }: { profileId: string }) {
  const state = useAccount(profileId)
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

  // The top bar's Sign in leads here: the card comes into view each time it is followed.
  const location = useLocation()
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

      {state.phase === 'signed-out' && <SignedOut profileId={profileId} providers={state.providers} />}

      {state.phase === 'signed-in' && (
        <SignedIn
          profileId={profileId}
          account={state.account}
          providers={state.providers}
          busy={busy}
          problem={problem}
          onClearProblem={() => setProblem(null)}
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
          onSignOutAndRemove={() =>
            void act(async () => {
              // Nothing leaves this device until all of it is in the account, when it is saved there at all.
              if (savesToAccount(cloudController.status()) && !(await cloudController.saveBeforeLeaving()))
                throw new Error(
                  'Your latest progress could not be saved to your account, so nothing was removed. Check your connection and try again.',
                )
              await signOutAccount(profileId)
              await removeActiveProfile()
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

      {state.phase !== 'signed-in' && <Problem text={problem} />}
    </section>
  )
}

function Problem({ text }: { text: string | null }) {
  return (
    text && (
      <p className={styles.problem} role="alert">
        {text}
      </p>
    )
  )
}

interface SignedOutProps {
  profileId: string
  providers: readonly Provider[]
}

function SignedOut({ profileId, providers }: SignedOutProps) {
  return (
    <>
      <p className={styles.note}>Save your progress and train on any device.</p>
      <div className={styles.ways} role="group" aria-label="Sign in with">
        {providers.map((provider) => (
          <ButtonLink
            key={provider}
            className={styles.control}
            to={signInUrl(provider, profileId, { via: countedSource() })}
            reloadDocument
            onClick={() => countSignInPress(provider)}
          >
            {PROVIDER_NAMES[provider]}
          </ButtonLink>
        ))}
      </div>
      <p className={styles.small}>
        For anyone 13 or older. We never see your email address. <Link to={PRIVACY_PATH}>Privacy</Link>
      </p>
    </>
  )
}

interface SignedInProps {
  profileId: string
  account: Account
  providers: readonly Provider[]
  busy: boolean
  /** What went wrong with the last request, shown where it was made. */
  problem: string | null
  onClearProblem: () => void
  onRemove: (provider: Provider) => void
  onSignOut: () => void
  /** Signing out on a shared computer: the profile and its progress leave this device. */
  onSignOutAndRemove: () => void
  onDelete: () => void
}

function SignedIn({
  profileId,
  account,
  providers,
  busy,
  problem,
  onClearProblem,
  onRemove,
  onSignOut,
  onSignOutAndRemove,
  onDelete,
}: SignedInProps) {
  const [open, setOpen] = useState<'manage' | 'sign-out' | null>(null)
  // A window opens without the last one's error.
  const show = (next: 'manage' | 'sign-out') => {
    onClearProblem()
    setOpen(next)
  }
  const close = () => setOpen(null)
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
        <div className={styles.who}>
          <span className="visually-hidden">Signed in as </span>
          <strong>{account.name}</strong>
          <CloudLine />
        </div>
      </div>
      <CloudNotice />
      {!open && <Problem text={problem} />}

      <div className={styles.actions}>
        <CloudButton className={styles.control} />
        <Button className={styles.control} aria-haspopup="dialog" onClick={() => show('manage')}>
          <Settings2 size={16} aria-hidden="true" />
          Manage
        </Button>
        <Button className={styles.control} aria-haspopup="dialog" onClick={() => show('sign-out')}>
          <LogOut size={16} aria-hidden="true" />
          Sign Out
        </Button>
      </div>

      {open === 'manage' && (
        <Dialog title="Manage Account" onClose={close}>
          <SignInMethods
            profileId={profileId}
            account={account}
            providers={providers}
            busy={busy}
            onRemove={onRemove}
          />
          <YourData busy={busy} onDelete={onDelete} />
          <KeptVersions className={styles.side} />
          <Problem text={problem} />
        </Dialog>
      )}
      {open === 'sign-out' && (
        <Dialog title="Sign Out" onClose={close}>
          <SignOutChoice busy={busy} onKeep={onSignOut} onRemove={onSignOutAndRemove} />
          <Problem text={problem} />
        </Dialog>
      )}
    </>
  )
}

/** Every way to sign in, in the server's order: remove one that is set up, or add one that is not. */
function SignInMethods({
  profileId,
  account,
  providers,
  busy,
  onRemove,
}: Pick<SignedInProps, 'profileId' | 'account' | 'providers' | 'busy' | 'onRemove'>) {
  // The last way in stays: without it the account could never be opened again.
  const removable = account.identities.length > 1
  const identityOf = (provider: Provider) =>
    account.identities.find((identity) => identity.provider === provider)
  // One the server no longer offers can still be removed.
  const shown = PROVIDERS.filter((provider) => providers.includes(provider) || identityOf(provider))
  return (
    <section className={styles.group} aria-labelledby="sign-in-methods-title">
      <h3 id="sign-in-methods-title" className={styles.subtitle}>
        Ways to Sign In
      </h3>
      <ul className={styles.list}>
        {shown.map((provider) => {
          const identity = identityOf(provider)
          return (
            <li key={provider} className={styles.method}>
              <span className={styles.who}>
                {PROVIDER_NAMES[provider]}
                {identity && <span className={styles.muted}> · {identity.name}</span>}
              </span>
              {!identity && (
                <ButtonLink
                  className={styles.side}
                  to={signInUrl(provider, profileId, { link: true })}
                  reloadDocument
                  aria-label={`Add ${PROVIDER_NAMES[provider]} as a way to sign in`}
                >
                  Add
                </ButtonLink>
              )}
              {identity && removable && (
                <Button
                  className={styles.side}
                  onClick={() => onRemove(provider)}
                  disabled={busy}
                  aria-label={`Remove ${PROVIDER_NAMES[provider]} as a way to sign in`}
                >
                  Remove
                </Button>
              )}
              {identity && !removable && <span className={styles.muted}>In use</span>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** What the account keeps: a copy of it to download, or all of it deleted, which asks once more first. */
function YourData({ busy, onDelete }: Pick<SignedInProps, 'busy' | 'onDelete'>) {
  const [confirming, setConfirming] = useState(false)
  return (
    <section className={styles.group} aria-labelledby="your-data-title">
      <h3 id="your-data-title" className={styles.subtitle}>
        Your Data
      </h3>
      <div className={styles.pair}>
        <DownloadSave className={styles.control} />
        <Button
          className={cx(styles.control, confirming && styles.danger)}
          onClick={confirming ? onDelete : () => setConfirming(true)}
          disabled={busy}
          aria-label={confirming ? 'Delete my account for good' : 'Delete my account'}
        >
          <Trash2 size={16} aria-hidden="true" />
          {confirming ? 'Delete for Good' : 'Delete'}
        </Button>
      </div>
      <p className={styles.note}>
        Deleting removes everything Castle Vision keeps about your account. Your training stays on this
        device. <Link to={PRIVACY_PATH}>Privacy</Link>
      </p>
    </section>
  )
}

interface SignOutChoiceProps {
  busy: boolean
  onKeep: () => void
  onRemove: () => void
}

/**
 * Signing out asks whether this profile's progress stays on the device, or leaves with the player, as on a shared
 * computer (docs/plans/accounts-and-cloud-save.md, "First sign-in, new devices and shared computers").
 */
function SignOutChoice({ busy, onKeep, onRemove }: SignOutChoiceProps) {
  const saved = savesToAccount(useCloudStatus())
  return (
    <>
      <p className={styles.note}>
        {saved
          ? 'Keep your progress on this device? On a shared computer, remove it: it stays in your account, and signing in again brings it back.'
          : 'This profile’s progress is not saved to your account, so removing it from this device deletes it for good. Download a backup first to keep it.'}
      </p>
      <div className={styles.pair}>
        <Button
          className={cx(styles.control, !saved && styles.danger)}
          onClick={onRemove}
          disabled={busy}
          aria-label={`Sign out and ${saved ? 'remove' : 'delete'} the progress on this device`}
        >
          <Trash2 size={16} aria-hidden="true" />
          {saved ? 'Remove' : 'Delete'}
        </Button>
        <Button
          className={styles.control}
          variant="primary"
          onClick={onKeep}
          disabled={busy}
          aria-label="Sign out and keep the progress on this device"
        >
          <HardDrive size={16} aria-hidden="true" />
          Keep
        </Button>
      </div>
    </>
  )
}
