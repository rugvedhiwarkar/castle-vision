/** Formats a duration as `m:ss` or `h:mm:ss`. Negative values clamp to zero. */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const ss = String(seconds).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${ss}` : `${minutes}:${ss}`
}

/** Seconds with one decimal, e.g. `4.2s`. */
export const formatSeconds = (ms: number): string => `${(ms / 1000).toFixed(1)}s`

const dateFormatter = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export const formatDate = (epochMs: number): string => dateFormatter.format(epochMs)

const inUnits = (n: number, unit: string): string => `in ${n} ${unit}${n === 1 ? '' : 's'}`

/** A wait in words, rounded to the largest whole unit: "in 10 minutes", "in 3 days"; "now" once it is over. */
export function formatWait(ms: number): string {
  if (ms <= 0) return 'now'
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return 'in less than a minute'
  if (minutes < 60) return inUnits(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (hours < 24) return inUnits(hours, 'hour')
  return inUnits(Math.round(hours / 24), 'day')
}
