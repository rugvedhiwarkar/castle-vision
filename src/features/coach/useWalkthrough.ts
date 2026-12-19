import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePersistentState } from '@/hooks/usePersistentState'
import type { GameFacts } from './facts'
import { coachSettingsStore, coachWalkthroughsStore, withWalkthrough, writerChoice } from './persistence'
import { gameWalkthrough } from './templates'
import type { Walkthrough } from './walkthrough'
import { createWriter } from './writers'

export type WalkthroughState =
  | { phase: 'template' }
  | { phase: 'writing' }
  | { phase: 'ai'; model: string; at: number }
  | { phase: 'error'; message: string }

export interface GameWalkthrough {
  walkthrough: Walkthrough
  state: WalkthroughState
  /** Whether a Claude API key is set, so the coach can write. */
  canAsk: boolean
  ask: () => void
}

/**
 * The coach's walkthrough of one game: Claude's, once asked for and remembered under
 * `key`, and otherwise the rule-written one. Asking again replaces the saved review.
 */
export function useWalkthrough(key: string, facts: GameFacts): GameWalkthrough {
  const [settings] = usePersistentState(coachSettingsStore)
  const [saved] = usePersistentState(coachWalkthroughsStore)
  const [writing, setWriting] = useState<string | null>(null)
  const [error, setError] = useState<{ key: string; message: string } | null>(null)
  const controller = useRef<AbortController | null>(null)

  // A page left mid-write stops paying for text nobody will read.
  useEffect(() => () => controller.current?.abort(), [])

  const choice = useMemo(() => writerChoice(settings), [settings])
  const ask = useCallback(() => {
    if (!choice) return
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    setError(null)
    setWriting(key)
    Promise.all([import('./commentary'), createWriter(choice)])
      .then(async ([{ writeWalkthrough }, writer]) => ({
        walkthrough: await writeWalkthrough(writer, { facts, signal: abort.signal }),
        model: writer.model,
      }))
      .then(
        ({ walkthrough, model }) => {
          coachWalkthroughsStore.set((current) =>
            withWalkthrough(current, key, { walkthrough, model, at: Date.now() }),
          )
          setWriting(null)
        },
        (failure: unknown) => {
          if (abort.signal.aborted) return
          setWriting(null)
          setError({ key, message: failure instanceof Error ? failure.message : String(failure) })
        },
      )
  }, [facts, key, choice])

  const entry = saved[key]
  const template = useMemo(() => gameWalkthrough(facts), [facts])
  const walkthrough = entry?.walkthrough ?? template
  const canAsk = choice !== null
  if (writing === key) return { walkthrough, state: { phase: 'writing' }, canAsk, ask }
  if (error?.key === key)
    return { walkthrough, state: { phase: 'error', message: error.message }, canAsk, ask }
  if (entry) return { walkthrough, state: { phase: 'ai', model: entry.model, at: entry.at }, canAsk, ask }
  return { walkthrough, state: { phase: 'template' }, canAsk, ask }
}
