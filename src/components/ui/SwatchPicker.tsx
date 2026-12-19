import { useRef, type KeyboardEvent } from 'react'
import { cx } from '@/lib/cx'
import styles from './SwatchPicker.module.css'

interface SwatchPickerProps<T extends string> {
  label: string
  value: T
  options: readonly { value: T; label: string; color: string }[]
  onChange: (value: T) => void
}

const STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/** Colour chooser as a radio group of round swatches (roving tabindex, arrow keys). */
export function SwatchPicker<T extends string>({ label, value, options, onChange }: SwatchPickerProps<T>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEPS[event.key]
    if (step === undefined) return
    event.preventDefault()
    const index =
      (options.findIndex((option) => option.value === value) + step + options.length) % options.length
    const next = options[index]
    if (!next) return
    onChange(next.value)
    buttons.current[index]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={label} className={styles.group} onKeyDown={onKeyDown}>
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
            aria-label={option.label}
            title={option.label}
            tabIndex={checked ? 0 : -1}
            className={cx(styles.swatch, checked && styles.checked)}
            style={{ backgroundColor: option.color }}
            onClick={() => onChange(option.value)}
          />
        )
      })}
    </div>
  )
}
