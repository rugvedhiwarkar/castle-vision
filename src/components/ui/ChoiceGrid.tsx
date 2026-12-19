import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from '@/lib/cx'
import styles from './ChoiceGrid.module.css'

export interface ChoiceGridProps<T extends string> {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  /** Visual preview rendered above each option's label. */
  renderPreview: (value: T) => ReactNode
  /** Keep the label for assistive tech only, e.g. when a settings row already shows it. */
  hideLabel?: boolean
  /** Small previews beside each label instead of large square ones above it. */
  compact?: boolean
  /** Smaller square cards, for rows of pictures that speak for themselves. */
  dense?: boolean
}

const STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/** A radio group of visual cards (WAI-ARIA radio pattern with roving tabindex). */
export function ChoiceGrid<T extends string>({
  label,
  value,
  options,
  onChange,
  renderPreview,
  hideLabel = false,
  compact = false,
  dense = false,
}: ChoiceGridProps<T>) {
  const labelId = useId()
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  // With the current value not on show, the first card keeps the group reachable by keyboard.
  const hasChecked = options.some((option) => option.value === value)

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEPS[event.key]
    if (step === undefined) return
    event.preventDefault()
    const current = options.findIndex((option) => option.value === value)
    const index = (current + step + options.length) % options.length
    const next = options[index]
    if (!next) return
    onChange(next.value)
    buttons.current[index]?.focus()
  }

  return (
    <div className={cx(styles.root, compact && styles.compact, dense && styles.dense)}>
      <span id={labelId} className={hideLabel ? 'visually-hidden' : styles.label}>
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={labelId} className={styles.grid} onKeyDown={onKeyDown}>
        {options.map((option, index) => {
          const checked = option.value === value
          return (
            <button
              key={option.value}
              ref={(element) => {
                buttons.current[index] = element
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked || (!hasChecked && index === 0) ? 0 : -1}
              className={cx(styles.card, checked && styles.checked)}
              onClick={() => onChange(option.value)}
            >
              <span className={styles.preview} aria-hidden="true">
                {renderPreview(option.value)}
              </span>
              <span className={styles.name}>{option.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
