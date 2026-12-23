import { avatarPicture } from '../avatarPictures'
import { avatarColor, initialOf, type ProfileLook } from '../model'
import styles from './Avatar.module.css'

/** A profile's picture, or its initial on its colour. Decorative: the name is always shown or announced beside it. */
export function Avatar({ profile, size = 28 }: { profile: ProfileLook & { name: string }; size?: number }) {
  const picture = profile.avatar && avatarPicture(profile.avatar)
  return (
    <span
      className={styles.avatar}
      style={{
        backgroundColor: avatarColor(profile.color),
        inlineSize: size,
        blockSize: size,
        fontSize: size * 0.5,
      }}
      aria-hidden="true"
    >
      {picture ? <img className={styles.picture} src={picture} alt="" /> : initialOf(profile.name)}
    </span>
  )
}
