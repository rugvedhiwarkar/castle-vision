import { useSyncExternalStore } from 'react'

/**
 * Whether an analysis dialog is open anywhere. Trainers read it to hold their automatic
 * advance to the next puzzle, which would otherwise close the analysis under the player.
 */
let openCount = 0
const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const isOpen = () => openCount > 0

/** Marks an analysis as open; call the returned function when it closes. */
export function markAnalysisOpen(): () => void {
  openCount += 1
  listeners.forEach((listener) => listener())
  let closed = false
  return () => {
    if (closed) return
    closed = true
    openCount -= 1
    listeners.forEach((listener) => listener())
  }
}

export const useAnalysisOpen = (): boolean => useSyncExternalStore(subscribe, isOpen, isOpen)
