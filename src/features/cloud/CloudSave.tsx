import { useEffect, useState, useSyncExternalStore } from 'react'
import { CloudDownload, Combine, Download, Laptop, RefreshCw, Save } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { backupFileName, downloadBlob } from '@/lib/download'
import { blobStoreFor } from '@/lib/storage/blobStore'
import { STORAGE_NAMESPACE } from '@/lib/storage/names'
import { activeProfile } from '@/features/profiles/model'
import { profilesStore } from '@/features/profiles/persistence'
import { expiresAt } from './backups'
import { cloudController, downloadCloudSave, useCloudStatus } from './cloudSync'
import { savesToAccount } from './controller'
import { syncStateStore, type KeptBackup } from './persistence'
import { statusWords } from './words'
import styles from './CloudSave.module.css'

const MINUTE = 60 * 1000

/** The time, moving on each minute, so "saved 5 minutes ago" stays true while the card is open. */
function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE)
    return () => clearInterval(timer)
  }, [])
  return now
}

const dateOf = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })

async function downloadKept(backup: KeptBackup): Promise<void> {
  const blob = await blobStoreFor(STORAGE_NAMESPACE).get(backup.key)
  if (!blob) return
  downloadBlob(
    backupFileName(activeProfile(profilesStore.get()).name, new Date(backup.at), '-replaced'),
    blob,
  )
}

/** What needs the player's attention about the cloud save: a choice to make, or why it is not saving. */
export function CloudNotice() {
  const status = useCloudStatus()
  const problem = statusWords(status, 0)?.problem
  return (
    <>
      {status.phase === 'off' && (
        <p className={styles.note}>
          Saving to your account is not available here yet. Your progress stays on this device.
        </p>
      )}
      {status.phase === 'taken' && (
        <p className={styles.note}>
          This account already saves the progress of <strong>{status.profileName}</strong>, another profile on
          this device. Each account saves one profile: switch to {status.profileName}, or sign in here with
          another account.
        </p>
      )}
      {status.phase === 'choose' && <Choice />}
      {problem && <p className={styles.problem}>{problem}</p>}
    </>
  )
}

/** When the progress was last saved, in a line. */
export function CloudLine() {
  const words = statusWords(useCloudStatus(), useMinuteClock())
  return (
    words && (
      <p className={styles.note} role="status">
        {words.line}
      </p>
    )
  )
}

/** Saves now, or loads what another device saved; nothing while the profile does not save to the account. */
export function CloudButton({ className }: { className?: string | undefined }) {
  const status = useCloudStatus()
  if (status.phase === 'load-waiting')
    return (
      <Button className={className} variant="primary" onClick={() => void cloudController.load()}>
        <CloudDownload size={16} aria-hidden="true" />
        Load
      </Button>
    )
  if (!statusWords(status, 0)) return null
  return (
    <Button
      className={className}
      onClick={() => void cloudController.syncNow()}
      disabled={status.phase === 'working'}
    >
      <RefreshCw size={16} aria-hidden="true" />
      Save
    </Button>
  )
}

/** Versions of the progress the account replaced, kept on this device for a while. */
export function KeptVersions({ className }: { className?: string | undefined }) {
  const { backups } = useSyncExternalStore(syncStateStore.subscribe, syncStateStore.get, syncStateStore.get)
  if (backups.length === 0) return null
  return (
    <section className={styles.backups} aria-labelledby="kept-versions-title">
      <h3 id="kept-versions-title" className={styles.subtitle}>
        Replaced Versions
      </h3>
      <ul className={styles.list}>
        {backups.map((backup) => (
          <li key={backup.key} className={styles.backup}>
            <span>
              {dateOf(backup.at)}
              <span className={styles.muted}>
                {' '}
                · {backup.reason === 'replaced' ? 'at sign-in' : 'changed on two devices'} · kept until{' '}
                {dateOf(expiresAt(backup))}
              </span>
            </span>
            <Button
              className={className}
              onClick={() => void downloadKept(backup)}
              aria-label={`Download the version replaced on ${dateOf(backup.at)}`}
            >
              Download
            </Button>
          </li>
        ))}
      </ul>
      <p className={styles.note}>Restore a downloaded one from Backup to see it as a profile of its own.</p>
    </section>
  )
}

/** The player's own copy of what the account keeps, as a backup file that restores as a profile. */
export function DownloadSave({ className }: { className?: string | undefined }) {
  const status = useCloudStatus()
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle')
  const download = async () => {
    setState('working')
    try {
      await downloadCloudSave()
      setState('idle')
    } catch {
      setState('failed')
    }
  }
  if (!savesToAccount(status)) return null
  return (
    <>
      <Button
        className={className}
        onClick={() => void download()}
        disabled={state === 'working'}
        aria-label="Download my cloud save"
      >
        <Download size={16} aria-hidden="true" />
        Download
      </Button>
      {state === 'failed' && (
        <p className={styles.problem} role="alert">
          The cloud save could not be downloaded. Check your connection and try again.
        </p>
      )}
    </>
  )
}

/** Signing in with another account than the one this profile's progress was saved to. */
function Choice() {
  return (
    <>
      <p className={styles.note}>
        The progress on this device was last saved to a different account. Which should this account keep? Its
        own starts empty if the account is new. Whatever is replaced stays on this device as a backup you can
        download.
      </p>
      <div className={styles.choices}>
        <Button variant="primary" onClick={() => void cloudController.choose('remote')}>
          <CloudDownload size={16} aria-hidden="true" />
          Use this account’s
        </Button>
        <Button onClick={() => void cloudController.choose('join')}>
          <Combine size={16} aria-hidden="true" />
          Combine both
        </Button>
        <Button onClick={() => void cloudController.choose('local')}>
          <Laptop size={16} aria-hidden="true" />
          Use this device’s
        </Button>
      </div>
    </>
  )
}

/**
 * Offers changes another device saved; like the update bar, it never reloads the page on its own. After a sign-in that
 * combined two devices' progress, it says so until closed.
 */
export function CloudBar() {
  const status = useCloudStatus()
  const { joined } = useSyncExternalStore(syncStateStore.subscribe, syncStateStore.get, syncStateStore.get)
  if (joined && status.phase === 'ready')
    return (
      <div className={styles.bar} role="status">
        <span>Signed in. This device’s progress was added to your account.</span>
        <Button onClick={() => syncStateStore.set((state) => ({ ...state, joined: false }))}>OK</Button>
      </div>
    )
  if (status.phase !== 'load-waiting') return null
  return (
    <div className={styles.bar} role="status">
      <span>Progress from your other device is ready.</span>
      <Button variant="primary" onClick={() => void cloudController.load()}>
        <Save size={16} aria-hidden="true" />
        Load
      </Button>
    </div>
  )
}
