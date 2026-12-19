import { useMemo, useRef, useState, type FormEvent } from 'react'
import { ChartColumn, Download, Plus, Trash2, Upload } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { SwatchPicker } from '@/components/ui/SwatchPicker'
import { CommunityAccount } from '@/features/community/CommunityAccount'
import { gamesSettingsStore } from '@/features/games/store'
import { usePersistentState } from '@/hooks/usePersistentState'
import { currentBrowser, storageRisk, type StorageRisk } from '@/lib/storage/keepData'
import {
  createProfile,
  deleteProfile,
  downloadBackup,
  restoreProfile,
  switchProfile,
  useProfiles,
} from './actions'
import { setLevel } from '@/features/onboarding/applyLevel'
import { FindLevelButton } from '@/features/onboarding/components/FindLevelButton'
import { Placement } from '@/features/onboarding/components/Placement'
import { RatingLookup } from '@/features/onboarding/components/RatingLookup'
import { Avatar } from './components/Avatar'
import { LevelPicker } from './components/LevelPicker'
import {
  activeProfile,
  AVATAR_COLORS,
  NAME_MAX_LENGTH,
  profilesOf,
  RATING_GOAL,
  updateProfile,
  type AvatarColorId,
  type Profile,
} from './model'
import { profilesStore } from './persistence'
import styles from './ProfilePage.module.css'

const COLOR_OPTIONS = AVATAR_COLORS.map(({ id, color }) => ({ value: id, label: id, color }))

/** The active profile, the device's other profiles, and backups. */
export function ProfilePage() {
  const state = useProfiles()
  const profile = activeProfile(state)
  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>profile</h1>
        <p className={styles.lead}>
          Each profile keeps its own progress, games and settings on this device. Back up a profile to move it
          to another computer.
        </p>
      </header>
      <YourProfile key={profile.id} profile={profile} />
      <CommunityAccount key={`community-${profile.id}`} profileId={profile.id} />
      <Profiles profiles={profilesOf(state)} activeId={profile.id} />
      <Backup />
    </div>
  )
}

function YourProfile({ profile }: { profile: Profile }) {
  const [name, setName] = useState(profile.name)
  const [goal, setGoal] = useState(profile.ratingGoal === null ? '' : String(profile.ratingGoal))
  const [games, setGames] = usePersistentState(gamesSettingsStore)
  const [username, setUsername] = useState(games.chessComUsername)
  const [placing, setPlacing] = useState(false)
  const update = (patch: Parameters<typeof updateProfile>[2]) =>
    profilesStore.set((state) => updateProfile(state, profile.id, patch))

  const saveGoal = () => {
    const value = Number.parseInt(goal, 10)
    const valid = Number.isFinite(value) && value >= RATING_GOAL.min && value <= RATING_GOAL.max
    update({ ratingGoal: valid ? value : null })
    if (!valid) setGoal('')
  }

  return (
    <section className={styles.card} aria-labelledby="you-title">
      <div className={styles.cardHeader}>
        <Avatar profile={{ name, color: profile.color }} size={44} />
        <h2 id="you-title" className={styles.cardTitle}>
          {profile.name}
        </h2>
        <Link to="/stats" className={styles.statsLink}>
          <ChartColumn size={16} aria-hidden="true" />
          Your stats
        </Link>
      </div>

      <label className={styles.field}>
        <span className={styles.label}>Name</span>
        <input
          className={styles.input}
          value={name}
          maxLength={NAME_MAX_LENGTH}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => name.trim() && update({ name })}
        />
      </label>

      <div className={styles.field}>
        <span className={styles.label}>Colour</span>
        <SwatchPicker<AvatarColorId>
          label="Avatar colour"
          value={profile.color}
          options={COLOR_OPTIONS}
          onChange={(color) => update({ color })}
        />
      </div>

      <div className={styles.field}>
        {placing ? (
          <Placement
            start={profile.level?.rating}
            onDone={(level) => {
              setLevel(level)
              setPlacing(false)
            }}
            onCancel={() => setPlacing(false)}
          />
        ) : (
          <>
            <LevelPicker value={profile.level} onChange={setLevel} />
            <RatingLookup onFound={setLevel} />
            <FindLevelButton onClick={() => setPlacing(true)} />
          </>
        )}
        <span className={styles.hint}>
          Sets Maia&rsquo;s strength in Play and where your puzzle rating starts (until you have solved
          puzzles), and suggests courses and Woodpecker sets that fit.
        </span>
      </div>

      <label className={styles.field}>
        <span className={styles.label}>Rating goal</span>
        <input
          className={styles.input}
          inputMode="numeric"
          value={goal}
          placeholder="For example 1500"
          onChange={(event) => setGoal(event.target.value.replace(/\D/g, '').slice(0, 4))}
          onBlur={saveGoal}
        />
        <span className={styles.hint}>
          The rating you are working towards ({RATING_GOAL.min}–{RATING_GOAL.max}). Leave empty for none.
        </span>
      </label>

      <label className={styles.field}>
        <span className={styles.label}>Chess.com username</span>
        <input
          className={styles.input}
          value={username}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setUsername(event.target.value)}
          onBlur={() => setGames({ ...games, chessComUsername: username.trim() })}
        />
        <span className={styles.hint}>
          Used to fetch your games on the <Link to="/games">Your games</Link> page.
        </span>
      </label>
    </section>
  )
}

function Profiles({ profiles, activeId }: { profiles: readonly Profile[]; activeId: string }) {
  const [confirming, setConfirming] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState<AvatarColorId>('green')

  const add = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) createProfile({ name, color })
  }

  return (
    <section className={styles.card} aria-labelledby="profiles-title">
      <h2 id="profiles-title" className={styles.cardTitle}>
        Profiles on this device
      </h2>
      <ul className={styles.profiles}>
        {profiles.map((entry) => (
          <li key={entry.id} className={styles.profileRow}>
            <Avatar profile={entry} />
            <span className={styles.profileName}>{entry.name}</span>
            {entry.id === activeId ? (
              <span className={styles.badge}>in use</span>
            ) : confirming === entry.id ? (
              <span className={styles.confirm} role="alert">
                Delete {entry.name} and all their progress?
                <Button
                  onClick={() => {
                    setConfirming(null)
                    void deleteProfile(entry.id)
                  }}
                >
                  Delete
                </Button>
                <Button onClick={() => setConfirming(null)}>Keep</Button>
              </span>
            ) : (
              <span className={styles.rowActions}>
                <Button onClick={() => switchProfile(entry.id)}>Switch</Button>
                <button
                  type="button"
                  className={styles.iconButton}
                  aria-label={`Delete ${entry.name}`}
                  onClick={() => setConfirming(entry.id)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>

      {adding ? (
        <form className={styles.addForm} onSubmit={add}>
          <label className={styles.field}>
            <span className={styles.label}>Name</span>
            <input
              className={styles.input}
              value={name}
              maxLength={NAME_MAX_LENGTH}
              // The form opens on request, so moving focus into it is expected.
              // oxlint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <SwatchPicker<AvatarColorId>
            label="Avatar colour"
            value={color}
            options={COLOR_OPTIONS}
            onChange={setColor}
          />
          <div className={styles.rowActions}>
            <Button type="submit" variant="primary" disabled={!name.trim()}>
              Create and switch
            </Button>
            <Button onClick={() => setAdding(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <Button onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden="true" />
          Add a profile
        </Button>
      )}
    </section>
  )
}

/** How to install where the browser deletes saved data after a week away. */
const INSTALL_STEPS: Record<NonNullable<StorageRisk>, { browser: string; steps: string }> = {
  ios: {
    browser: 'On iPhone and iPad, the browser',
    steps: 'add Castle Vision to your Home Screen (Share, then Add to Home Screen)',
  },
  'mac-safari': { browser: 'Safari', steps: 'add Castle Vision to the Dock (File, then Add to Dock)' },
}

function Backup() {
  const file = useRef<HTMLInputElement>(null)
  const risk = useMemo(() => storageRisk(currentBrowser()), [])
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
      <p className={styles.hint}>
        A backup is one file with this profile’s progress, games, puzzles and settings. Restoring it on any
        device adds it as a new profile, so nothing there is overwritten.
      </p>
      {risk && (
        <p className={styles.notice}>
          {INSTALL_STEPS[risk].browser} deletes a website’s saved data after seven days without a visit. To
          keep your progress, {INSTALL_STEPS[risk].steps}, or download a backup now and then.
        </p>
      )}
      <div className={styles.rowActions}>
        <Button variant="primary" onClick={() => void download()}>
          <Download size={16} aria-hidden="true" />
          Download a backup
        </Button>
        <Button onClick={() => file.current?.click()}>
          <Upload size={16} aria-hidden="true" />
          Restore from a backup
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
      {status && (
        <p
          className={status.tone === 'error' ? styles.error : styles.hint}
          role={status.tone === 'error' ? 'alert' : 'status'}
        >
          {status.text}
        </p>
      )}
    </section>
  )
}
