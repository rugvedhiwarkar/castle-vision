import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Search } from 'lucide-react'
import { cx } from '@/lib/cx'
import { BUILT_IN_THEMES, COLOR_THEMES, type AppThemeDefinition } from '@/preferences/themes'
import styles from './ThemePicker.module.css'

interface ThemePickerProps {
  value: string
  onChange: (themeId: string) => void
}

const ALL_THEMES: readonly AppThemeDefinition[] = [...BUILT_IN_THEMES, ...COLOR_THEMES]

const STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/**
 * Monkeytype-style theme list: every theme drawn in its own colours, filterable by name.
 * A radio group with a roving tab stop; arrow keys move through the visible themes.
 */
export function ThemePicker({ value, onChange }: ThemePickerProps) {
  const searchId = useId()
  const [query, setQuery] = useState('')
  const buttons = useRef(new Map<string, HTMLButtonElement>())

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return needle ? ALL_THEMES.filter((theme) => theme.label.toLowerCase().includes(needle)) : ALL_THEMES
  }, [query])

  // The tab stop sits on the selected theme, or on the first one when it is filtered out.
  const tabStop = visible.some((theme) => theme.id === value) ? value : visible[0]?.id

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEPS[event.key]
    if (step === undefined) return
    event.preventDefault()
    const current = visible.findIndex((theme) => theme.id === document.activeElement?.getAttribute('data-id'))
    const next = visible[(Math.max(current, 0) + step + visible.length) % visible.length]
    if (!next) return
    onChange(next.id)
    buttons.current.get(next.id)?.focus()
  }

  return (
    <div className={styles.root}>
      <label className={styles.search} htmlFor={searchId}>
        <Search size={15} aria-hidden="true" />
        <input
          id={searchId}
          type="search"
          placeholder={`search ${ALL_THEMES.length} themes…`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      <div role="radiogroup" aria-label="Colour theme" className={styles.grid} onKeyDown={onKeyDown}>
        {visible.map((theme) => {
          const checked = theme.id === value
          const { bg, main, sub, text } = theme.colors
          return (
            <button
              key={theme.id}
              ref={(element) => {
                if (element) buttons.current.set(theme.id, element)
                else buttons.current.delete(theme.id)
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              data-id={theme.id}
              tabIndex={theme.id === tabStop ? 0 : -1}
              className={cx(styles.theme, checked && styles.checked)}
              style={{ background: bg, color: text, outlineColor: main }}
              onClick={() => onChange(theme.id)}
            >
              <span className={styles.name}>{theme.label}</span>
              <span className={styles.dots} aria-hidden="true">
                <span style={{ background: main }} />
                <span style={{ background: sub }} />
                <span style={{ background: text }} />
              </span>
            </button>
          )
        })}
        {visible.length === 0 && <p className={styles.empty}>No theme matches “{query}”.</p>}
      </div>
    </div>
  )
}
