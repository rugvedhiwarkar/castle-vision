import { focusKind, isNextKey } from './nextKey'
import { useHotkeys } from './useHotkeys'

/** Enter, Space and → press the page's Next action while `enabled` (see {@link isNextKey}). */
export function useNextKey(onNext: () => void, enabled = true): void {
  useHotkeys((event) => {
    if (!isNextKey(event.key, focusKind(event.target))) return
    event.preventDefault()
    onNext()
  }, enabled)
}
