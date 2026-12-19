import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { HotkeyScope, useHotkeyScope } from '@/hooks/useHotkeys'
import { markAnalysisOpen } from '../openState'
import { AnalysisBoard, type AnalysisGame } from './AnalysisBoard'
import styles from './AnalysisDialog.module.css'

interface AnalysisDialogProps {
  game: AnalysisGame
  title: string
  onClose: () => void
}

/**
 * The analysis board over the current page, so closing it returns to exactly where you
 * were: the same puzzle, lesson or game. The page's hotkeys pause while it is open.
 */
export function AnalysisDialog({ game, title, onClose }: AnalysisDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const scope = useHotkeyScope()

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    const markClosed = markAnalysisOpen()
    return () => {
      markClosed()
      element.close()
    }
  }, [])

  return (
    // Escape closes a modal dialog natively; `close` reports it.
    <dialog ref={dialog} className={styles.dialog} aria-label={title} onClose={onClose}>
      <HotkeyScope value={scope}>
        <header className={styles.header}>
          <h2 className={styles.title}>{title}</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close analysis">
            <X size={20} aria-hidden="true" />
            <kbd>Esc</kbd>
          </button>
        </header>
        <AnalysisBoard game={game} />
      </HotkeyScope>
    </dialog>
  )
}
