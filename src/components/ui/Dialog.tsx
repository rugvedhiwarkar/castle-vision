import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import styles from './Dialog.module.css'

interface DialogProps {
  title: string
  /** Escape, the cross and a click outside all lead here; stop rendering the dialog then. */
  onClose: () => void
  /** Its width where the screen allows it, in pixels. */
  width?: number
  children: ReactNode
}

/** A modal window over the page, open for as long as it is rendered. */
export function Dialog({ title, onClose, width = 440, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // A layout effect closes it before React takes it off the page, which gives the focus back to what opened it.
  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    // The content fills the dialog, so a click on the dialog itself is one on the backdrop around it.
    const closeOutside = (event: MouseEvent) => event.target === element && element.close()
    element.addEventListener('click', closeOutside)
    return () => {
      element.removeEventListener('click', closeOutside)
      element.close()
    }
  }, [])

  return (
    // Escape closes a modal dialog natively; `close` reports it.
    <dialog
      ref={dialog}
      className={styles.dialog}
      style={{ maxInlineSize: width }}
      aria-labelledby={titleId}
      onClose={onClose}
    >
      <div className={styles.content}>
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <button
            type="button"
            className={styles.close}
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
