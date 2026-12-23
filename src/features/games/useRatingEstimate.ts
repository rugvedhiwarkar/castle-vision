import { useEffect, useState } from 'react'
import { z } from 'zod'
import { maiaEngine } from '@/features/play/engine'
import { useEngineStatus } from '@/features/play/useMaiaGame'
import { usePersistentState } from '@/hooks/usePersistentState'
import { opposite, type Color } from '@/lib/chess/square'
import { later, mergeRecords, newestEntries } from '@/lib/storage/merges'
import { createPersistentStore } from '@/lib/storage/persistentStore'
import type { Game } from './model'
import { estimateRatings, type FitMove } from './ratingFit'
import type { GameReview } from './review'

const estimateSchema = z.object({
  white: z.number().int().nullable(),
  black: z.number().int().nullable(),
  at: z.number(),
})

export type RatingEstimate = z.output<typeof estimateSchema>

/** Estimates kept, so a game is fitted once; the oldest go first. */
const ESTIMATE_LIMIT = 300

/** Game ratings by game id. */
export const ratingEstimatesStore = createPersistentStore({
  key: 'games.ratingEstimates',
  cloud: true,
  version: 1,
  schema: z.record(z.string(), estimateSchema),
  fallback: {},
  merge: (versions) => newestEntries(mergeRecords(versions, later), ESTIMATE_LIMIT),
})

export function withEstimate(
  estimates: Readonly<Record<string, RatingEstimate>>,
  gameId: string,
  estimate: RatingEstimate,
): Record<string, RatingEstimate> {
  const entries = Object.entries({ ...estimates, [gameId]: estimate })
    .toSorted(([, a], [, b]) => b.at - a.at)
    .slice(0, ESTIMATE_LIMIT)
  return Object.fromEntries(entries)
}

/** The moves that show how a player plays: theory and forced moves say nothing about it. */
export const fitMoves = (game: Game, review: GameReview): FitMove[] =>
  review.moves
    .filter((move) => move.classification !== 'book' && move.classification !== 'forced')
    .map((move) => ({
      color: move.color,
      fen: move.fenBefore,
      uci: move.uci,
      opponentRating: game[opposite(move.color)].rating,
    }))

export type RatingEstimateState =
  | { phase: 'done'; ratings: Record<Color, number | null> }
  | { phase: 'running'; progress: number }
  /** Maia is not downloaded yet; the owner starts the estimate. */
  | { phase: 'waiting'; start: () => void }
  | { phase: 'error'; message: string; retry: () => void }

/**
 * Each player's game rating for an analysed game, fitted with Maia once and then kept. It
 * starts by itself when Maia is already on this device; otherwise the owner starts it.
 */
export function useRatingEstimate(game: Game, review: GameReview | null): RatingEstimateState | null {
  const [estimates] = usePersistentState(ratingEstimatesStore)
  const engine = useEngineStatus()
  const [requested, setRequested] = useState(false)
  const [progress, setProgress] = useState<{ gameId: string; value: number } | null>(null)
  const [failure, setFailure] = useState<{ gameId: string; attempt: number; message: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const saved = estimates[game.id]
  const { id: gameId } = game

  // Whether Maia is already stored decides if the estimate may start unasked.
  useEffect(() => {
    void maiaEngine.probe()
  }, [])

  const available = engine.phase === 'ready' || (engine.phase === 'idle' && engine.cached === true)
  const failed = failure?.gameId === gameId && failure.attempt === attempt
  const go = !saved && review !== null && (available || requested) && !failed

  useEffect(() => {
    if (!go) return
    const controller = new AbortController()
    const moves = fitMoves(game, review)
    maiaEngine
      .load()
      .then(() =>
        estimateRatings(
          moves,
          (fen, ratings) =>
            maiaEngine.analyseAt(fen, ratings).then((answers) => answers.map((answer) => answer.moves)),
          {
            signal: controller.signal,
            onProgress: (done, total) => setProgress({ gameId, value: done / total }),
          },
        ),
      )
      .then(
        (ratings) =>
          ratingEstimatesStore.set((current) =>
            withEstimate(current, gameId, { ...ratings, at: Date.now() }),
          ),
        (error: unknown) => {
          if (controller.signal.aborted) return
          setFailure({ gameId, attempt, message: error instanceof Error ? error.message : String(error) })
        },
      )
    return () => controller.abort()
  }, [go, game, gameId, review, attempt])

  if (!review) return null
  if (saved) return { phase: 'done', ratings: { white: saved.white, black: saved.black } }
  if (failed && failure)
    return { phase: 'error', message: failure.message, retry: () => setAttempt((n) => n + 1) }
  if (go) return { phase: 'running', progress: progress?.gameId === gameId ? progress.value : 0 }
  return { phase: 'waiting', start: () => setRequested(true) }
}
