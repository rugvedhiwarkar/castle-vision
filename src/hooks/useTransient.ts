import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * A value that clears itself after `durationMs`. Showing a new value restarts the timer.
 * Used for short-lived UI feedback such as answer flashes.
 */
export function useTransient<T>(durationMs: number): readonly [T | null, (value: T) => void, () => void] {
  const [value, setValue] = useState<T | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const clear = useCallback(() => {
    window.clearTimeout(timer.current)
    setValue(null)
  }, [])

  const show = useCallback(
    (next: T) => {
      window.clearTimeout(timer.current)
      setValue(next)
      timer.current = window.setTimeout(() => setValue(null), durationMs)
    },
    [durationMs],
  )

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return [value, show, clear] as const
}
