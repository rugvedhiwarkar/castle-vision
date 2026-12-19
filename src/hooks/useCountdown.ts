import { useEffect, useState } from 'react'
import { useLatest } from './useLatest'

const TICK_MS = 100

/**
 * Milliseconds remaining until `deadline` (epoch ms), clamped to `[0, totalMs]`.
 * Fires `onExpire` once when the deadline passes. A `null` deadline disables the clock.
 */
export function useCountdown(deadline: number | null, totalMs: number, onExpire: () => void): number {
  const [now, setNow] = useState(() => Date.now())
  const onExpireRef = useLatest(onExpire)

  useEffect(() => {
    if (deadline === null) return
    const id = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= deadline) {
        window.clearInterval(id)
        onExpireRef.current()
      }
    }, TICK_MS)
    return () => window.clearInterval(id)
  }, [deadline, onExpireRef])

  if (deadline === null) return totalMs
  return Math.min(totalMs, Math.max(0, deadline - now))
}
