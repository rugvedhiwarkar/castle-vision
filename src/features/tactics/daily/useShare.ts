import { useCallback } from 'react'
import { countUsage } from '@/features/usage/usage'
import { useClipboard } from '@/hooks/useClipboard'
import { useMediaQuery } from '@/hooks/useMediaQuery'

const KEY = 'daily'

/** Sends a text to a friend: the phone's own share sheet, or the clipboard on a computer. */
export function useShare() {
  const { feedback, copy } = useClipboard()
  const touch = useMediaQuery('(pointer: coarse)')

  const share = useCallback(
    async (text: string) => {
      countUsage('daily-shared', '')
      if (touch && 'share' in navigator) {
        try {
          await navigator.share({ text })
          return
        } catch (error) {
          // Closing the sheet is an answer; anything else falls back to the clipboard.
          if (error instanceof DOMException && error.name === 'AbortError') return
        }
      }
      await copy(KEY, text)
    },
    [touch, copy],
  )

  return { share, copied: feedback === null ? null : feedback.ok }
}
