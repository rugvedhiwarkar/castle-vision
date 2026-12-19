import { useEffect, useState } from 'react'
import {
  cacheStorageExplorerCache,
  ExplorerError,
  fetchExplorer,
  type ExplorerAnswer,
  type ExplorerProblem,
  type ExplorerQuery,
} from '@/lib/lichess/explorer'

/** Waits for the player to stop clicking through moves before asking Lichess. */
const DEBOUNCE_MS = 250

const cache = cacheStorageExplorerCache()

type Outcome = { kind: 'ready'; answer: ExplorerAnswer } | { kind: 'error'; problem: ExplorerProblem }

export type ExplorerStatus =
  /** `previous`: the last answer, kept on screen while the next one loads. */
  { kind: 'loading'; previous: ExplorerAnswer | null } | Outcome

/**
 * Statistics for `query` (keep it referentially stable, e.g. with `useMemo`). With no
 * token nothing is fetched. Loading is derived: the latest outcome belongs to another query.
 */
export function useExplorer(query: ExplorerQuery, token: string | null): ExplorerStatus {
  const [settled, setSettled] = useState<{ query: ExplorerQuery; outcome: Outcome } | null>(null)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    const id = window.setTimeout(() => {
      fetchExplorer(query, { token, cache, now: Date.now(), signal: controller.signal })
        .then((answer) => setSettled({ query, outcome: { kind: 'ready', answer } }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return
          const problem = error instanceof ExplorerError ? error.problem : 'unavailable'
          setSettled({ query, outcome: { kind: 'error', problem } })
        })
    }, DEBOUNCE_MS)
    return () => {
      window.clearTimeout(id)
      controller.abort()
    }
  }, [query, token])

  if (settled?.query === query) return settled.outcome
  return { kind: 'loading', previous: settled?.outcome.kind === 'ready' ? settled.outcome.answer : null }
}
