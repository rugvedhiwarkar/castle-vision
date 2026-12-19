import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import styles from './NotationInput.module.css'

interface NotationInputProps {
  running: boolean
  /** A miss is being shown: what was typed stays visible but can't be sent again. */
  paused: boolean
  onSubmit: (text: string) => void
  onEscape: () => void
}

/** Answers with written notation. The parent remounts it for each question, which clears it. */
export function NotationInput({ running, paused, onSubmit, onEscape }: NotationInputProps) {
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (running) inputRef.current?.focus()
  }, [running])

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim() !== '' && !paused) onSubmit(text)
      }}
    >
      <input
        ref={inputRef}
        className={styles.input}
        type="text"
        aria-label="Move in notation"
        placeholder="Nf3"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={8}
        disabled={!running}
        readOnly={paused}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // Page shortcuts don't fire inside a text box.
          if (event.key === 'Escape') onEscape()
        }}
      />
      <Button type="submit" disabled={!running || paused}>
        Check <kbd className={styles.kbd}>Enter</kbd>
      </Button>
    </form>
  )
}
