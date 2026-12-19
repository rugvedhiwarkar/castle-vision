import { useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * A ref that always holds the latest committed value. Lets long-lived callbacks
 * (timers, third-party event handlers) read current state without resubscribing.
 */
export function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value)
  useLayoutEffect(() => {
    ref.current = value
  })
  return ref
}
