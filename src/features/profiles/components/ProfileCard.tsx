import { useState, type FormEvent } from 'react'
import { ChartColumn, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { createProfile, deleteProfile, switchProfile } from '../actions'
import { AVATAR_COLORS, NAME_MAX_LENGTH, updateProfile, type Profile } from '../model'
import { profilesStore } from '../persistence'
import styles from '../ProfilePage.module.css'
import { Avatar } from './Avatar'
import { AvatarPicker } from './AvatarPicker'

/** Who is training: the name and picture of this profile, and the others on this device. */
export function ProfileCard({ profile, profiles }: { profile: Profile; profiles: readonly Profile[] }) {
  const [name, setName] = useState(profile.name)
  const [choosing, setChoosing] = useState(false)
  const update = (patch: Parameters<typeof updateProfile>[2]) =>
    profilesStore.set((state) => updateProfile(state, profile.id, patch))

  return (
    <div className={styles.card}>
      <section className={styles.you} aria-labelledby="you-title">
        <button
          type="button"
          className={styles.picture}
          aria-label="Change your picture"
          onClick={() => setChoosing(true)}
        >
          <Avatar profile={{ ...profile, name }} size={112} />
          <span className={styles.pencil}>
            <Pencil size={15} aria-hidden="true" />
          </span>
        </button>
        <h2 id="you-title" className={styles.name}>
          {profile.name}
        </h2>
        <ButtonLink to="/stats" className={styles.small}>
          <ChartColumn size={16} aria-hidden="true" />
          Your Stats
        </ButtonLink>
      </section>

      <label className={styles.field}>
        <span className={styles.label}>Name</span>
        <input
          className={styles.input}
          value={name}
          maxLength={NAME_MAX_LENGTH}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => (name.trim() ? update({ name }) : setName(profile.name))}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        />
      </label>

      {choosing && (
        <AvatarPicker name={name} look={profile} onChoose={update} onClose={() => setChoosing(false)} />
      )}

      <Profiles profiles={profiles} activeId={profile.id} />
    </div>
  )
}

function Profiles({ profiles, activeId }: { profiles: readonly Profile[]; activeId: string }) {
  const [confirming, setConfirming] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')

  const add = (event: FormEvent) => {
    event.preventDefault()
    // The welcome that follows asks for a picture; until then each profile gets the next colour.
    const color = AVATAR_COLORS[profiles.length % AVATAR_COLORS.length]?.id ?? 'green'
    if (name.trim()) createProfile({ name, color })
  }

  return (
    <section className={styles.device} aria-labelledby="profiles-title">
      <div className={styles.header}>
        <h2 id="profiles-title" className={styles.cardTitle}>
          On This Device
        </h2>
        {!adding && (
          <Button className={styles.small} aria-label="Add a profile" onClick={() => setAdding(true)}>
            <Plus size={14} aria-hidden="true" />
            Add
          </Button>
        )}
      </div>
      <ul className={styles.profiles}>
        {profiles.map((entry) => (
          <li key={entry.id} className={styles.profileRow}>
            <Avatar profile={entry} />
            <span className={styles.profileName}>{entry.name}</span>
            {entry.id === activeId ? (
              <span className={styles.muted}>In use</span>
            ) : confirming === entry.id ? (
              <span className={styles.confirm} role="alert">
                Delete {entry.name} and all their progress?
                <Button
                  className={styles.small}
                  onClick={() => {
                    setConfirming(null)
                    void deleteProfile(entry.id)
                  }}
                >
                  Delete
                </Button>
                <Button className={styles.small} onClick={() => setConfirming(null)}>
                  Keep
                </Button>
              </span>
            ) : (
              <span className={styles.rowActions}>
                <Button className={styles.small} onClick={() => switchProfile(entry.id)}>
                  Switch
                </Button>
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

      {adding && (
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
          <div className={styles.rowActions}>
            <Button type="submit" variant="primary" className={styles.control} disabled={!name.trim()}>
              Create
            </Button>
            <Button className={styles.control} onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
