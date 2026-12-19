import { CoachPortrait } from '@/features/coach/CoachPortrait'
import styles from './CoachRemark.module.css'

/** The coach's word on the round just played. */
export function CoachRemark({ text }: { text: string }) {
  return (
    <div className={styles.remark}>
      <CoachPortrait className={styles.portrait} />
      <p className={styles.text}>{text}</p>
    </div>
  )
}
