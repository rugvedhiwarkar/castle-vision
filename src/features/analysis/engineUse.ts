import { useSyncExternalStore } from 'react'

/**
 * Whether someone is watching Stockfish think right now (an analysis board is showing
 * live lines). Background work such as game analysis waits meanwhile, so the board answers
 * at once instead of queueing behind it.
 */
let users = 0
const listeners = new Set<() => void>()

export const subscribeLiveEngine = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const isLiveEngineInUse = (): boolean => users > 0

/** Marks the live engine as in use; call the returned function when done. */
export function markLiveEngineInUse(): () => void {
  users += 1
  listeners.forEach((listener) => listener())
  let released = false
  return () => {
    if (released) return
    released = true
    users -= 1
    listeners.forEach((listener) => listener())
  }
}

export const useLiveEngineInUse = (): boolean =>
  useSyncExternalStore(subscribeLiveEngine, isLiveEngineInUse, isLiveEngineInUse)
