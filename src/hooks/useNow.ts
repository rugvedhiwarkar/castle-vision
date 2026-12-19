import { useEffect, useState } from 'react'

/** A clock reading that re-renders every `intervalMs` while `enabled`. */
export function useNow(enabled: boolean, intervalMs = 250, clock: () => number = performanceClock): number {
  const [now, setNow] = useState(clock)

  useEffect(() => {
    if (!enabled) return
    const id = window.setInterval(() => setNow(clock()), intervalMs)
    return () => window.clearInterval(id)
  }, [enabled, intervalMs, clock])

  return now
}

function performanceClock(): number {
  return performance.now()
}
