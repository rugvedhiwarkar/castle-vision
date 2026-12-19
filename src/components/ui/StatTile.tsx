import type { ReactNode } from 'react'
import { cx } from '@/lib/cx'
import styles from './StatTile.module.css'

export interface StatTileProps {
  label: string
  value: ReactNode
  tone?: 'neutral' | 'success' | 'danger'
}

export function StatTile({ label, value, tone = 'neutral' }: StatTileProps) {
  return (
    <div className={styles.tile}>
      <dt className={styles.label}>{label}</dt>
      <dd className={cx(styles.value, styles[tone])}>{value}</dd>
    </div>
  )
}
