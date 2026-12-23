import { useMemo, useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useAccount } from '@/features/community/accountStore'
import { currentBrowser, storageRisk, type StorageRisk } from '@/lib/storage/keepData'
import { downloadBackup, restoreProfile, useProfiles } from '../actions'
import { activeProfile } from '../model'
import styles from '../ProfilePage.module.css'

/** How to install where the browser deletes saved data after a week away. */
const INSTALL_STEPS: Record<NonNullable<StorageRisk>, { browser: string; steps: string }> = {
  ios: {
    browser: 'On iPhone and iPad, the browser',
    steps: 'add Castle Vision to your Home Screen (Share, then Add to Home Screen)',
  },
  'mac-safari': { browser: 'Safari', steps: 'add Castle Vision to the Dock (File, then Add to Dock)' },
}

/** What else keeps progress through the seven-day rule: the account, signed in or not yet. */
function accountClause(account: ReturnType<typeof useAccount>): string {
  if (account.phase === 'signed-in' && account.cloudSave) return ', or rely on the copy your account keeps'
  if (account.phase === 'signed-out' && account.providers.length > 0)
    return ', sign in to keep a copy in your account, or download a backup now and then'
  return ', or download a backup now and then'
}

/** One file with everything, to keep or to move to another device. */
export function BackupCard() {
  const file = useRef<HTMLInputElement>(null)
  const risk = useMemo(() => storageRisk(currentBrowser()), [])
  const account = useAccount(activeProfile(useProfiles()).id)
  const [status, setStatus] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)

  const download = async () => {
    setStatus({ tone: 'info', text: 'Preparing your backup…' })
    try {
      await downloadBackup()
      setStatus({ tone: 'info', text: 'Backup downloaded. Keep the file somewhere safe.' })
    } catch (error) {
      setStatus({ tone: 'error', text: `The backup could not be made: ${(error as Error).message}` })
    }
  }

  const restore = async (picked: File | undefined) => {
    if (!picked) return
    setStatus({ tone: 'info', text: 'Restoring…' })
    try {
      await restoreProfile(await picked.text())
    } catch (error) {
      setStatus({ tone: 'error', text: (error as Error).message })
    }
  }

  return (
    <section className={styles.card} aria-labelledby="backup-title">
      <h2 id="backup-title" className={styles.cardTitle}>
        Backup
      </h2>
      <p
        className={status?.tone === 'error' ? styles.error : styles.hint}
        role={status?.tone === 'error' ? 'alert' : 'status'}
      >
        {status?.text ?? 'One file with all your progress. Restoring adds it as a new profile.'}
      </p>
      {risk && (
        <p className={styles.notice}>
          {INSTALL_STEPS[risk].browser} deletes a website’s saved data after seven days without a visit. To
          keep your progress, {INSTALL_STEPS[risk].steps}
          {accountClause(account)}.
        </p>
      )}
      <div className={styles.actions}>
        <Button className={styles.control} onClick={() => void download()}>
          <Download size={16} aria-hidden="true" />
          Download
        </Button>
        <Button className={styles.control} onClick={() => file.current?.click()}>
          <Upload size={16} aria-hidden="true" />
          Restore
        </Button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const picked = event.target.files?.[0]
            event.target.value = ''
            void restore(picked)
          }}
        />
      </div>
    </section>
  )
}
