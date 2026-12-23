import { useId } from 'react'
import { cx } from '@/lib/cx'
import styles from './ToggleChips.module.css'

interface ToggleChipsProps<T extends string | number> {
  label: string
  options: readonly { value: T; label: string }[]
  selected: readonly T[]
  /** Called with the new selection; never empty, as the last chip cannot be switched off. */
  onChange: (selected: T[]) => void
  /** One equal chip to a row, for long labels. */
  stacked?: boolean
}

/** A multi-select row of toggle buttons. */
export function ToggleChips<T extends string | number>({
  label,
  options,
  selected,
  onChange,
  stacked = false,
}: ToggleChipsProps<T>) {
  const labelId = useId()

  const toggle = (value: T) => {
    const on = selected.includes(value)
    if (on && selected.length === 1) return
    const next = on ? selected.filter((item) => item !== value) : [...selected, value]
    onChange(options.map((option) => option.value).filter((option) => next.includes(option)))
  }

  return (
    <div className={styles.group}>
      <span id={labelId} className={styles.label}>
        {label}
      </span>
      <div role="group" aria-labelledby={labelId} className={cx(styles.chips, stacked && styles.stacked)}>
        {options.map((option) => {
          const on = selected.includes(option.value)
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              className={cx(styles.chip, on && styles.on)}
              onClick={() => toggle(option.value)}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
