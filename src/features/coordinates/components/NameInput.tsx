import { useEffect, useRef } from 'react'
import type { File } from '@/lib/chess/square'
import styles from './NameInput.module.css'

interface NameInputProps {
  running: boolean
  /** A miss is being shown: the box keeps focus but takes no answers. */
  paused: boolean
  pendingFile: File | null
  onType: (text: string) => void
  onEscape: () => void
}

/** Answers by typing: the second character completes the square, with no Enter needed. */
export function NameInput({ running, paused, pendingFile, onType, onEscape }: NameInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (running) inputRef.current?.focus()
  }, [running])

  return (
    <input
      ref={inputRef}
      className={styles.input}
      type="text"
      aria-label="Square name"
      placeholder="e4"
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      maxLength={2}
      disabled={!running}
      readOnly={paused}
      value={pendingFile ?? ''}
      onChange={(event) => onType(event.target.value)}
      onKeyDown={(event) => {
        // Page shortcuts don't fire inside a text box.
        if (event.key === 'Escape') onEscape()
      }}
    />
  )
}
