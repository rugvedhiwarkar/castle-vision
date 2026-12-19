import { cx } from '@/lib/cx'
import { COACH } from './persona'
import styles from './CoachPortrait.module.css'
import portrait from './viktor-vale.webp'

interface CoachPortraitProps {
  /** Rings the portrait while the coach is speaking or writing. */
  speaking?: boolean
  className?: string
}

/**
 * The coach's portrait, cropped to a circle. The picture was supplied by the owner (see the
 * README's credits); it ships at 320 px, twice the largest size it is shown at.
 */
export function CoachPortrait({ speaking = false, className }: CoachPortraitProps) {
  return (
    <span className={cx(styles.portrait, speaking && styles.speaking, className)}>
      <img className={styles.image} src={portrait} alt={COACH.name} draggable={false} />
    </span>
  )
}
