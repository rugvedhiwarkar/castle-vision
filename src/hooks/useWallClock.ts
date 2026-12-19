import { useEffect, useState } from 'react'

/**
 * The current time (epoch ms), refreshed every `intervalMs`. For calendar logic such as
 * "today's goal", so a page left open past midnight moves on to the new day.
 */
export function useWallClock(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])

  return now
}
