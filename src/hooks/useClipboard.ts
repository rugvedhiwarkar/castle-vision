import { useCallback } from 'react'
import { useTransient } from './useTransient'

export interface CopyFeedback {
  /** Identifies what was copied, so a list can mark the right row. */
  key: string
  ok: boolean
}

/** Copies text to the clipboard and briefly remembers whether it worked. */
export function useClipboard(feedbackMs = 2000) {
  const [feedback, show] = useTransient<CopyFeedback>(feedbackMs)

  const copy = useCallback(
    async (key: string, text: string) => {
      try {
        await navigator.clipboard.writeText(text)
        show({ key, ok: true })
      } catch {
        // Denied permission or an insecure context.
        show({ key, ok: false })
      }
    },
    [show],
  )

  return { feedback, copy }
}
