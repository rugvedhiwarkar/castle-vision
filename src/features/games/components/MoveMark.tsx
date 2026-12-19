import type { CSSProperties } from 'react'
import { cx } from '@/lib/cx'
import { CLASSIFICATION_LABELS, type Classification } from '../classification'
import { MARK_STYLES } from '../classificationStyle'
import styles from './MoveMark.module.css'

interface MoveMarkProps {
  mark: Classification
  large?: boolean
  /** Hidden from screen readers when the mark's name is written next to it anyway. */
  decorative?: boolean
}

/** A move's mark as a small coloured disc, named for screen readers. */
export function MoveMark({ mark, large = false, decorative = false }: MoveMarkProps) {
  const { symbol, background, foreground } = MARK_STYLES[mark]
  const style = { '--mark-bg': background, '--mark-fg': foreground } as CSSProperties
  return (
    <span
      className={cx(styles.mark, large && styles.large)}
      style={style}
      title={CLASSIFICATION_LABELS[mark]}
      aria-hidden={decorative || undefined}
    >
      <span aria-hidden="true">{symbol}</span>
      {!decorative && <span className="visually-hidden">{CLASSIFICATION_LABELS[mark]}</span>}
    </span>
  )
}
