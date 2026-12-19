import { avatarColor, initialOf, type Profile } from '../model'
import styles from './Avatar.module.css'

/** A profile's initial on its colour. Decorative: the name is always shown or announced beside it. */
export function Avatar({ profile, size = 28 }: { profile: Pick<Profile, 'name' | 'color'>; size?: number }) {
  return (
    <span
      className={styles.avatar}
      style={{
        background: avatarColor(profile.color),
        inlineSize: size,
        blockSize: size,
        fontSize: size * 0.5,
      }}
      aria-hidden="true"
    >
      {initialOf(profile.name)}
    </span>
  )
}
