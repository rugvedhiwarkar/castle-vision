import type { ReactNode } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { AVATAR_GROUPS } from '../avatars'
import { AVATAR_COLORS, type ProfileLook } from '../model'
import { Avatar } from './Avatar'
import styles from './AvatarPicker.module.css'

interface AvatarPickerProps {
  name: string
  look: ProfileLook
  onChoose: (look: ProfileLook) => void
  onClose: () => void
}

/** Every picture a profile can wear, and its initial on each colour, in one window: one click chooses and closes it. */
export function AvatarPicker({ name, look, onChoose, onClose }: AvatarPickerProps) {
  const option = (label: string, choice: ProfileLook, chosen: boolean) => (
    <button
      key={label}
      type="button"
      className={styles.option}
      aria-label={label}
      aria-pressed={chosen}
      title={label}
      onClick={() => {
        onChoose(choice)
        onClose()
      }}
    >
      <Avatar profile={{ name, ...choice }} size={64} />
    </button>
  )

  return (
    <Dialog title="Choose Your Picture" width={700} onClose={onClose}>
      {AVATAR_GROUPS.map(({ title, avatars }) => (
        <Group key={title} title={title}>
          {avatars.map(({ id, label }) =>
            option(label, { color: look.color, avatar: id }, look.avatar === id),
          )}
        </Group>
      ))}
      <Group title="Your Initial">
        {AVATAR_COLORS.map(({ id }) =>
          option(`Initial on ${id}`, { color: id, avatar: null }, look.avatar === null && look.color === id),
        )}
      </Group>
    </Dialog>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.group} aria-label={title}>
      <h3 className={styles.groupTitle}>{title}</h3>
      <div className={styles.options}>{children}</div>
    </section>
  )
}
