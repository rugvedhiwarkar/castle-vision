import { useId, useRef, type KeyboardEvent } from 'react'
import { cx } from '@/lib/cx'
import styles from './SegmentedControl.module.css'

export interface SegmentedOption<T> {
  value: T
  label: string
  disabled?: boolean
  /** Accessible description, e.g. why an option is unavailable. */
  hint?: string
}

export interface SegmentedControlProps<T extends string | number> {
  label: string
  value: T
  options: readonly SegmentedOption<T>[]
  onChange: (value: T) => void
  disabled?: boolean
  /** Keep the label for assistive tech only, e.g. when a settings row already shows it. */
  hideLabel?: boolean
}

/** Single-choice radio group following the WAI-ARIA radio pattern (roving tabindex, arrow keys). */
export function SegmentedControl<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  hideLabel = false,
}: SegmentedControlProps<T>) {
  const labelId = useId()
  const buttons = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (step === undefined) return
    event.preventDefault()
    const current = options.findIndex((option) => option.value === value)
    // Walk in the arrow's direction to the next enabled option, wrapping around.
    for (let offset = 1; offset < options.length; offset++) {
      const index = (current + step * offset + options.length * offset) % options.length
      const candidate = options[index]
      if (candidate && !candidate.disabled) {
        onChange(candidate.value)
        buttons.current[index]?.focus()
        return
      }
    }
  }

  return (
    <div className={styles.root}>
      <span id={labelId} className={hideLabel ? 'visually-hidden' : styles.label}>
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={labelId} className={styles.track} onKeyDown={onKeyDown}>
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
              tabIndex={checked ? 0 : -1}
              disabled={disabled || option.disabled}
              title={option.hint}
              className={cx(styles.option, checked && styles.checked)}
              onClick={() => onChange(option.value)}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
