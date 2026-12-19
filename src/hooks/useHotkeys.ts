import { createContext, useContext, useEffect, useState } from 'react'
import { useLatest } from './useLatest'

const isEditableTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

const PAGE_SCOPE = Symbol('page')

/** Open scopes, innermost last; only hotkeys of the innermost one fire. */
const scopes: symbol[] = [PAGE_SCOPE]

/** The hotkey scope components belong to; a modal provides its own. */
export const HotkeyScope = createContext<symbol>(PAGE_SCOPE)

/**
 * Opens a hotkey scope for as long as the calling component is mounted. Provide the
 * returned value through {@link HotkeyScope}: hotkeys outside it pause meanwhile, so a
 * modal's keys never also act on the page behind it.
 */
export function useHotkeyScope(): symbol {
  const [scope] = useState(() => Symbol('modal'))
  useEffect(() => {
    scopes.push(scope)
    return () => {
      const index = scopes.lastIndexOf(scope)
      if (index > 0) scopes.splice(index, 1)
    }
  }, [scope])
  return scope
}

/**
 * Subscribes a window-level keydown handler, ignoring keystrokes aimed at form fields
 * and modified chords (Ctrl/Meta/Alt) so browser shortcuts keep working. Only fires
 * while the component's {@link HotkeyScope} is the innermost one open.
 */
export function useHotkeys(handler: (event: KeyboardEvent) => void, enabled = true): void {
  const handlerRef = useLatest(handler)
  const scope = useContext(HotkeyScope)

  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (scopes.at(-1) !== scope) return
      if (event.defaultPrevented || event.repeat) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (isEditableTarget(event.target)) return
      handlerRef.current(event)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled, handlerRef, scope])
}
