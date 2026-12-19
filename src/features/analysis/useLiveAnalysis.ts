import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { usePreferences } from '@/preferences/usePreferences'
import { stockfish, type EngineAnalysis, type EngineStatus } from './engine'
import { markLiveEngineInUse } from './engineUse'

/** How deep Stockfish searches each position; deeper rarely changes the verdict at club level. */
export const ANALYSIS_DEPTH = 22

/** Updates reach React at most this often; Stockfish reports far faster than anyone can read. */
const UPDATE_INTERVAL_MS = 150

/** Finished analyses kept so stepping back and forth through a game is instant. */
const CACHE_LIMIT = 200

/**
 * Finished analyses by engine build, line count and position, shared by every page: what one
 * board searched, another (or a later visit) reads at once.
 */
const finished = new Map<string, EngineAnalysis>()
const cacheKey = (strength: string, lines: number, fen: string) => `${strength}|${lines}|${fen}`

/**
 * Reads finished analyses of other positions than the one on the board, such as the position
 * before a move being judged; null for a position not searched to the end yet.
 */
export function useFinishedAnalyses(lines: number): (fen: string) => EngineAnalysis | null {
  const { preferences } = usePreferences()
  const strength = preferences.engineStrength
  return useCallback((fen: string) => finished.get(cacheKey(strength, lines, fen)) ?? null, [strength, lines])
}

export interface LiveAnalysis {
  status: EngineStatus
  /** The latest result for `fen`, or null while the engine has nothing to say yet. */
  analysis: EngineAnalysis | null
}

const isAbort = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError'

/**
 * Analyses `fen` with the Stockfish build chosen in Preferences while `enabled`, searching
 * again whenever the position or the number of lines changes. Leaving a position stops its
 * search at once, so the engine always works on what is on the board.
 */
export function useLiveAnalysis(
  fen: string,
  { enabled, lines }: { enabled: boolean; lines: number },
): LiveAnalysis {
  const { preferences } = usePreferences()
  const engine = stockfish[preferences.engineStrength]
  const status = useSyncExternalStore(engine.subscribe, engine.getStatus, engine.getStatus)
  const [result, setResult] = useState<{ key: string; analysis: EngineAnalysis } | null>(null)
  const key = cacheKey(preferences.engineStrength, lines, fen)

  // Background analysis waits while the player watches the engine think.
  useEffect(() => (enabled ? markLiveEngineInUse() : undefined), [enabled])

  // A position searched to the end before is read straight from the cache, without a search.
  const cached = enabled ? finished.get(key) : undefined

  useEffect(() => {
    if (!enabled || finished.has(key)) return
    const controller = new AbortController()
    let pending: EngineAnalysis | null = null
    let timer: ReturnType<typeof setTimeout> | null = null
    const flush = () => {
      timer = null
      if (pending) setResult({ key, analysis: pending })
    }
    engine
      .analyse(fen, {
        limits: { depth: ANALYSIS_DEPTH },
        multiPv: lines,
        signal: controller.signal,
        onUpdate: (analysis) => {
          pending = analysis
          timer ??= setTimeout(flush, UPDATE_INTERVAL_MS)
        },
      })
      .then(
        (analysis) => {
          if (timer) clearTimeout(timer)
          finished.set(key, analysis)
          if (finished.size > CACHE_LIMIT) finished.delete(finished.keys().next().value ?? key)
          setResult({ key, analysis })
        },
        (error: unknown) => {
          // A failed load is reported through `status`; a cancelled search needs nothing.
          if (!isAbort(error) && engine.getStatus().phase !== 'error') console.error(error)
        },
      )
    return () => {
      controller.abort()
      if (timer) clearTimeout(timer)
    }
  }, [enabled, engine, fen, key, lines])

  return { status, analysis: cached ?? (enabled && result?.key === key ? result.analysis : null) }
}
