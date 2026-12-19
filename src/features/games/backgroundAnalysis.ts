import { useEffect, useSyncExternalStore } from 'react'

/** Games whose review page is open: the player is waiting, so the analyser skips its rests. */
const watched = new Map<string, number>()
import { stockfish } from '@/features/analysis/engine'
import { isLiveEngineInUse, subscribeLiveEngine } from '@/features/analysis/engineUse'
import { isAppInUse, subscribeAppActivity } from '@/lib/appActivity'
import { preferencesStore } from '@/preferences/persistence'
import { GameAnalyser, type AnalyserStatus } from './analyser'
import { ownPuzzlesStore } from './puzzles/store'
import { gamesStore } from './store'

/**
 * The app's one game analyser, using the Stockfish build chosen in Preferences. It is gentle:
 * it works only while the player is using the app (and not while they use the analysis
 * board), and rests after each position as long as it searched, so it uses about half the
 * processor time it otherwise would.
 */
export const gameAnalyser = new GameAnalyser({
  store: gamesStore,
  puzzles: ownPuzzlesStore,
  engine: () => {
    const engine = stockfish[preferencesStore.get().engineStrength]
    return { engine, build: engine.buildId }
  },
  isPaused: () => isLiveEngineInUse() || !isAppInUse(),
  subscribePause: (listener) => {
    const stopEngine = subscribeLiveEngine(listener)
    const stopActivity = subscribeAppActivity(listener)
    return () => {
      stopEngine()
      stopActivity()
    }
  },
  now: Date.now,
  restRatio: 1,
  isWatched: (gameId) => (watched.get(gameId) ?? 0) > 0,
})

export const useAnalyserStatus = (): AnalyserStatus =>
  useSyncExternalStore(gameAnalyser.subscribe, gameAnalyser.getStatus, gameAnalyser.getStatus)

/** Keeps the analyser working while the app is open. Mounted once, in the layout. */
export function useBackgroundGameAnalysis(): void {
  useEffect(() => {
    gameAnalyser.start()
    return () => gameAnalyser.stop()
  }, [])
}

/** Marks a game as awaited while its review is open, so it is analysed at full speed. */
export function useWatchedAnalysis(gameId: string): void {
  useEffect(() => {
    watched.set(gameId, (watched.get(gameId) ?? 0) + 1)
    return () => {
      const count = (watched.get(gameId) ?? 1) - 1
      if (count > 0) watched.set(gameId, count)
      else watched.delete(gameId)
    }
  }, [gameId])
}
