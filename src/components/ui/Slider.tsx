import { useId, type CSSProperties } from 'react'
import styles from './Slider.module.css'

interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  /** Text shown next to the track, e.g. "80%". */
  format?: (value: number) => string
}

/** A range input with a live value readout. */
export function Slider({ label, value, min, max, step, onChange, format = String }: SliderProps) {
  const id = useId()
  const percent = ((value - min) / (max - min)) * 100

  return (
    <div className={styles.root}>
      <input
        id={id}
        type="range"
        className={styles.range}
        aria-label={label}
        aria-valuetext={format(value)}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--fill': `${percent}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output htmlFor={id} className={styles.value}>
        {format(value)}
      </output>
    </div>
  )
}
