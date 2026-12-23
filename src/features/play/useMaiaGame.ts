import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { MovableConfig } from '@/components/chessboard/Chessboard'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useTransient } from '@/hooks/useTransient'
import { isInCheck, isPromotion, legalDestinations } from '@/lib/chess/position'
import type { Color, Square } from '@/lib/chess/square'
import { toUci, type PromotionPiece, type UciMove } from '@/lib/chess/uci'
import { defaultRng, pick } from '@/lib/random'
import { maiaEngine } from './engine'
import {
  agreeDraw,
  canOfferDraw,
  colorToMove,
  createGame,
  declineDraw,
  isPlayersTurn,
  opponentName,
  playMove,
  replay,
  resign,
  takeBack,
  takebackPlies,
  type Game,
} from './game'
import { acceptsDraw, chooseMove, thinkingDelayMs } from './maiaPlay'
import { currentGameStore, gameHistoryStore, HISTORY_LIMIT, type PlaySettings } from './persistence'
import { countUsage } from '@/features/usage/usage'

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * Applies a change to the current game. A game that has just finished is also filed in
 * the history, exactly once, at the moment it ends.
 */
function commitGame(update: (game: Game) => Game | null) {
  const current = currentGameStore.get()
  if (!current) return
  const next = update(current)
  if (!next || next === current) return
  currentGameStore.set(next)
  if (next.outcome && !current.outcome) {
    gameHistoryStore.set((history) =>
      [next, ...history.filter((game) => game.id !== next.id)].slice(0, HISTORY_LIMIT),
    )
    countUsage('game-finished', next.opponent)
  }
}

/** Starts a game from the setup choices; "random" picks a colour now. */
export function startGame(settings: PlaySettings, playerColor?: Color) {
  const color =
    playerColor ??
    (settings.color === 'random' ? pick(['white', 'black'] as const, defaultRng) : settings.color)
  currentGameStore.set(
    createGame(
      {
        opponent: settings.opponent,
        playerColor: color,
        maiaRating: settings.maiaRating,
        playerRating: settings.playerRating,
        style: settings.style,
      },
      { id: crypto.randomUUID(), now: Date.now() },
    ),
  )
  maiaEngine.load().catch(() => {
    // Reported through the engine status.
  })
}

/** Leaves the finished game and returns to the setup screen. */
export const closeGame = () => currentGameStore.set(null)

export const useEngineStatus = () =>
  useSyncExternalStore(maiaEngine.subscribe, maiaEngine.getStatus, maiaEngine.getStatus)

/** Drives the current game: the player's input, Maia's replies, takebacks, draws and review. */
export function useMaiaGame(game: Game) {
  const engine = useEngineStatus()
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)
  /** Bumped to snap the board back after a cancelled promotion. */
  const [revision, setRevision] = useState(0)
  /** The ply shown while reviewing earlier moves; `null` follows the game. */
  const [reviewPly, setReviewPly] = useState<number | null>(null)
  const [inferenceError, setInferenceError] = useState<string | null>(null)
  const [drawPending, setDrawPending] = useState(false)
  const [notice, showNotice] = useTransient<string>(3500)

  const timeline = useMemo(() => replay(game.moves), [game.moves])
  const livePly = timeline.fens.length - 1
  const shownPly = reviewPly === null ? livePly : Math.min(reviewPly, livePly)
  const live = shownPly === livePly
  const fen = timeline.fens[shownPly] ?? timeline.fens[0] ?? ''
  const liveFen = timeline.fens[livePly] ?? ''

  const maiaToMove = game.outcome === null && colorToMove(livePly) !== game.playerColor
  const ready = engine.phase === 'ready'
  const { id: gameId, maiaRating, playerRating, style } = game

  // Load Maia as soon as a game is on, so it is ready by its first move.
  useEffect(() => {
    if (game.outcome === null && engine.phase === 'idle') {
      maiaEngine.load().catch(() => {
        // Reported through the engine status.
      })
    }
  }, [game.outcome, engine.phase])

  // Maia's turn: predict, pick a move, and play it after a natural pause. After a
  // failure it waits until the player retries (which clears the error).
  useEffect(() => {
    if (!maiaToMove || !ready || inferenceError !== null) return
    const turn = new AbortController()
    const startedAt = performance.now()
    maiaEngine.analyse(liveFen, { self: maiaRating, opponent: playerRating }).then(
      (analysis) => {
        if (turn.signal.aborted) return
        const uci = chooseMove(analysis.moves, style, defaultRng)
        const wait = Math.max(0, thinkingDelayMs(livePly, defaultRng) - (performance.now() - startedAt))
        const timer = window.setTimeout(() => {
          // The game may have moved on (takeback, resignation) while Maia was thinking.
          commitGame((current) =>
            current.id === gameId && current.moves.length === livePly
              ? playMove(current, uci, Date.now())
              : null,
          )
        }, wait)
        turn.signal.addEventListener('abort', () => window.clearTimeout(timer))
      },
      (error: unknown) => {
        if (!turn.signal.aborted) setInferenceError(errorMessage(error))
      },
    )
    return () => turn.abort()
  }, [maiaToMove, ready, inferenceError, liveFen, livePly, gameId, maiaRating, playerRating, style])

  const commitPlayerMove = useCallback((move: UciMove) => {
    setReviewPly(null)
    commitGame((current) => (isPlayersTurn(current) ? playMove(current, toUci(move), Date.now()) : null))
  }, [])

  const move = useCallback(
    (from: Square, to: Square) => {
      if (isPromotion(liveFen, from, to)) setPendingPromotion({ from, to })
      else commitPlayerMove({ from, to })
    },
    [liveFen, commitPlayerMove],
  )

  const promote = useCallback(
    (piece: PromotionPiece) => {
      if (!pendingPromotion) return
      setPendingPromotion(null)
      commitPlayerMove({ ...pendingPromotion, promotion: piece })
    },
    [pendingPromotion, commitPlayerMove],
  )

  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null)
    setRevision((value) => value + 1)
  }, [])

  const undo = useCallback(() => {
    setPendingPromotion(null)
    setReviewPly(null)
    commitGame(takeBack)
  }, [])

  const resignGame = useCallback(() => commitGame((current) => resign(current, Date.now())), [])

  const offerDraw = useCallback(async () => {
    if (!canOfferDraw(game)) return
    setDrawPending(true)
    try {
      // The player is to move, so the prediction is from their side; Maia's score is the rest.
      const analysis = await maiaEngine.analyse(liveFen, { self: playerRating, opponent: maiaRating })
      const accepted = acceptsDraw(1 - analysis.expectedScore, livePly)
      commitGame((current) => {
        if (current.id !== gameId || current.moves.length !== livePly) return null
        return accepted ? agreeDraw(current, Date.now()) : declineDraw(current)
      })
      if (!accepted) showNotice(`${opponentName(game)} declines the draw and plays on.`)
    } catch (error) {
      showNotice(`Maia could not answer: ${errorMessage(error)}`)
    } finally {
      setDrawPending(false)
    }
  }, [game, liveFen, livePly, gameId, maiaRating, playerRating, showNotice])

  const retry = useCallback(() => {
    setInferenceError(null)
    if (engine.phase === 'error') {
      maiaEngine.load().catch(() => {
        // Reported through the engine status.
      })
    }
  }, [engine.phase])

  /** Shows the position after `ply`; reaching the latest position follows the game again. */
  const review = useCallback(
    (ply: number) => {
      const clamped = Math.max(0, Math.min(livePly, ply))
      setReviewPly(clamped === livePly ? null : clamped)
    },
    [livePly],
  )

  const lastMoveSource = timeline.moves[shownPly - 1]
  const lastMove = useMemo(
    () => (lastMoveSource ? ([lastMoveSource.from, lastMoveSource.to] as const) : null),
    [lastMoveSource],
  )
  const check = useMemo(() => isInCheck(fen), [fen])
  const playerToMove = live && isPlayersTurn(game) && !pendingPromotion
  const movable = useMemo<MovableConfig | null>(
    () => (playerToMove ? { color: game.playerColor, dests: legalDestinations(liveFen) } : null),
    [playerToMove, game.playerColor, liveFen],
  )

  return {
    timeline,
    engine,
    board: { fen, turnColor: colorToMove(shownPly), lastMove, check, movable, revision },
    shownPly,
    livePly,
    live,
    maiaToMove,
    pendingPromotion,
    inferenceError,
    drawPending,
    notice,
    canTakeBack: takebackPlies(game) > 0,
    canOfferDraw: canOfferDraw(game) && ready && !drawPending,
    move,
    promote,
    cancelPromotion,
    undo,
    resign: resignGame,
    offerDraw,
    retry,
    review,
  }
}

export type MaiaGameController = ReturnType<typeof useMaiaGame>

export function useCurrentGame() {
  return usePersistentState(currentGameStore)[0]
}
