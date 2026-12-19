import { useCallback, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { BOARD_SIZE } from '@/preferences/model'
import { usePreferences } from '@/preferences/usePreferences'

const KEY_STEP = 24

const clamp = (size: number) => Math.round(Math.min(BOARD_SIZE.max, Math.max(BOARD_SIZE.min, size)))

/**
 * Drag-to-resize for the board, shared by every board in the app. While dragging, the
 * size is written straight to the `--board-size` CSS variable; it is saved as a
 * preference when the drag ends. The saved size is what was actually rendered, so a
 * board capped by the layout never remembers a size it could not show.
 */
export function useBoardResize(boardRef: RefObject<HTMLElement | null>) {
  const { update } = usePreferences()

  const renderedWidth = useCallback(() => boardRef.current?.getBoundingClientRect().width ?? 0, [boardRef])

  const save = useCallback(() => {
    const width = renderedWidth()
    if (width > 0) update({ boardSize: clamp(width) })
  }, [renderedWidth, update])

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0) return
      event.preventDefault()
      const handle = event.currentTarget
      const board = boardRef.current
      if (!board) return
      const start = { x: event.clientX, y: event.clientY, width: renderedWidth() }
      const root = document.documentElement
      handle.setPointerCapture(event.pointerId)
      document.body.classList.add('board-resizing')
      board.classList.add('chessboard--resizing')

      const onMove = (move: globalThis.PointerEvent) => {
        // Follow whichever way the pointer moved further, as with a window corner.
        const delta = Math.max(move.clientX - start.x, move.clientY - start.y)
        root.style.setProperty('--board-size', `${clamp(start.width + delta)}px`)
      }
      const onEnd = () => {
        handle.removeEventListener('pointermove', onMove)
        handle.removeEventListener('pointerup', onEnd)
        handle.removeEventListener('pointercancel', onEnd)
        document.body.classList.remove('board-resizing')
        board.classList.remove('chessboard--resizing')
        save()
      }
      handle.addEventListener('pointermove', onMove)
      handle.addEventListener('pointerup', onEnd)
      handle.addEventListener('pointercancel', onEnd)
    },
    [boardRef, renderedWidth, save],
  )

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      const direction = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key]
      if (direction === undefined) return
      event.preventDefault()
      update({ boardSize: clamp(renderedWidth() + direction * KEY_STEP) })
    },
    [renderedWidth, update],
  )

  /** Back to fitting the page. */
  const reset = useCallback(() => update({ boardSize: null }), [update])

  return { onPointerDown, onKeyDown, reset }
}
