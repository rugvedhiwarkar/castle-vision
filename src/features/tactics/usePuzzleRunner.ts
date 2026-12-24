import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BoardShape, MovableConfig, SquareHighlight } from '@/components/chessboard/Chessboard'
import { useLatest } from '@/hooks/useLatest'
import { applyMove, isInCheck, isPromotion, legalDestinations, sideToMove } from '@/lib/chess/position'
import type { Square } from '@/lib/chess/square'
import type { PromotionPiece, UciMove } from '@/lib/chess/uci'
import {
  giveUp as giveUpPuzzle,
  hintedMove,
  initialPuzzleState,
  playReply,
  playSetup,
  positionAtPly,
  requestHint,
  solutionSteps,
  solvedUnaided,
  submitMove,
  type MoveMark,
  type PuzzleLine,
  type PuzzleState,
} from './puzzle'

const SETUP_DELAY_MS = 500
const REPLY_DELAY_MS = 350
const SOLUTION_STEP_MS = 700

export interface PuzzleOutcome {
  /** Solved with no mistake and no help; a hinted solve counts as a miss. */
  solved: boolean
  /** A hint or the solution was used. */
  assisted: boolean
  /** The player asked for the solution. */
  gaveUp: boolean
  /** How each of the player's correct moves was found. */
  marks: readonly MoveMark[]
  /** Thinking time: from the player's first opportunity to move until the decisive move. */
  ms: number
}

interface Playback {
  fen: string
  lastMove: UciMove
  /** Index into the remaining solution being shown. */
  step: number
  done: boolean
}

export interface PuzzleRunnerOptions {
  onFinish: (outcome: PuzzleOutcome) => void
  /** Called when the player's clock starts, with the `now()` timestamp. */
  onStart?: (at: number) => void
  /** Called for every accepted player move, the decisive one included (Puzzle Storm combos). */
  onCorrectMove?: () => void
  now?: () => number
  /** Pause before the opponent's setup move. */
  setupDelayMs?: number
  /** Pause before each scripted reply. */
  replyDelayMs?: number
  /** Replay the solution after a mistake; off when the next puzzle follows at once. */
  revealSolution?: boolean
  /** Takes a wrong move back so the player can try again, instead of failing the puzzle (the Daily Puzzle). */
  retry?: boolean
}

const systemClock = () => performance.now()

/** Drives one puzzle: setup move, player input, scripted replies and solution playback. */
export function usePuzzleRunner(
  line: PuzzleLine,
  {
    onFinish,
    onStart,
    onCorrectMove,
    now = systemClock,
    setupDelayMs = SETUP_DELAY_MS,
    replyDelayMs = REPLY_DELAY_MS,
    revealSolution = true,
    retry = false,
  }: PuzzleRunnerOptions,
) {
  const [state, setState] = useState<PuzzleState>(() => initialPuzzleState(line))
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [playback, setPlayback] = useState<Playback | null>(null)
  /** Bumped to force the board back to the model position after a cancelled move. */
  const [revision, setRevision] = useState(0)
  const startedAt = useRef<number | null>(null)
  const onFinishRef = useLatest(onFinish)
  const onStartRef = useLatest(onStart)
  const onCorrectMoveRef = useLatest(onCorrectMove)

  const finish = useCallback(
    (next: PuzzleState) => {
      if (next.phase !== 'solved' && next.phase !== 'failed') return
      const ms = startedAt.current === null ? 0 : now() - startedAt.current
      onFinishRef.current({
        solved: solvedUnaided(next),
        assisted: next.assisted,
        gaveUp: next.gaveUp,
        marks: next.marks,
        ms,
      })
    },
    [now, onFinishRef],
  )

  // Opponent's setup move, then the clock starts.
  useEffect(() => {
    if (state.phase !== 'setup') return
    const id = window.setTimeout(() => {
      const at = now()
      startedAt.current = at
      onStartRef.current?.(at)
      setState((current) => playSetup(line, current))
    }, setupDelayMs)
    return () => window.clearTimeout(id)
  }, [state.phase, line, now, onStartRef, setupDelayMs])

  // Opponent's scripted reply after a correct move.
  useEffect(() => {
    if (state.phase !== 'awaiting-reply') return
    const id = window.setTimeout(() => {
      const next = playReply(line, state)
      setState(next)
      finish(next)
    }, replyDelayMs)
    return () => window.clearTimeout(id)
  }, [state, line, finish, replyDelayMs])

  const commit = useCallback(
    (move: UciMove) => {
      const next = submitMove(line, state, move, { retry })
      if (next === state) return
      if (next.phase === 'awaiting-player') {
        setState(next)
        // The board has already made the move: put the piece back.
        setRevision((value) => value + 1)
        return
      }
      if (next.phase !== 'failed') onCorrectMoveRef.current?.()
      setState(next)
      finish(next)
    },
    [line, state, finish, onCorrectMoveRef, retry],
  )

  const move = useCallback(
    (from: Square, to: Square) => {
      if (state.phase !== 'awaiting-player') return
      if (isPromotion(state.fen, from, to)) setPendingPromotion({ from, to })
      else commit({ from, to })
    },
    [state, commit],
  )

  const promote = useCallback(
    (piece: PromotionPiece) => {
      if (!pendingPromotion) return
      setPendingPromotion(null)
      commit({ ...pendingPromotion, promotion: piece })
    },
    [pendingPromotion, commit],
  )

  // Cancelling re-syncs the board, snapping the dragged pawn back.
  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null)
    setRevision((value) => value + 1)
  }, [])

  const hint = useCallback(() => setState(requestHint), [])

  const giveUp = useCallback(() => {
    const next = giveUpPuzzle(state)
    if (next === state) return
    setPendingPromotion(null)
    setState(next)
    finish(next)
  }, [state, finish])

  // After a mistake: rewind to the position before it and animate the correct line.
  const showSolution = useCallback(() => {
    if (state.phase !== 'failed' || playback || !revealSolution) return
    const previousMove = state.ply === 0 ? line.setupMove : (line.solution[state.ply - 1] ?? line.setupMove)
    setPlayback({ fen: positionAtPly(line, state.ply), lastMove: previousMove, step: -1, done: false })
  }, [state, playback, line, revealSolution])

  // Reveal the solution automatically shortly after a mistake.
  useEffect(() => {
    if (state.phase !== 'failed' || playback || !revealSolution) return
    const id = window.setTimeout(showSolution, SOLUTION_STEP_MS)
    return () => window.clearTimeout(id)
  }, [state.phase, playback, showSolution, revealSolution])

  useEffect(() => {
    if (!playback || playback.done) return
    const steps = solutionSteps(line, state.ply)
    const id = window.setTimeout(() => {
      const nextIndex = playback.step + 1
      const step = steps[nextIndex]
      setPlayback(
        step
          ? { fen: step.fen, lastMove: step.move, step: nextIndex, done: nextIndex === steps.length - 1 }
          : { ...playback, done: true },
      )
    }, SOLUTION_STEP_MS)
    return () => window.clearTimeout(id)
  }, [playback, line, state.ply])

  const fen = playback?.fen ?? state.fen
  const turnColor = useMemo(() => sideToMove(fen), [fen])
  const check = useMemo(() => isInCheck(fen), [fen])
  const lastMoveSource = playback?.lastMove ?? state.lastMove
  const lastMove = useMemo(
    () => (lastMoveSource ? ([lastMoveSource.from, lastMoveSource.to] as const) : null),
    [lastMoveSource],
  )

  const movable = useMemo<MovableConfig | null>(
    () =>
      state.phase === 'awaiting-player' && !pendingPromotion
        ? { color: line.player, dests: legalDestinations(state.fen) }
        : null,
    [state.phase, state.fen, pendingPromotion, line.player],
  )

  const highlights = useMemo(() => {
    const map = new Map<Square, SquareHighlight>()
    if (state.mistake && !playback) map.set(state.mistake.to, 'wrong')
    if (state.phase === 'solved' && state.lastMove) map.set(state.lastMove.to, 'correct')
    const hinted = hintedMove(line, state)
    if (hinted && state.hint === 1) map.set(hinted.from, 'hint')
    return map
  }, [state, line, playback])

  /** The full hint is drawn as an arrow. */
  const shapes = useMemo<readonly BoardShape[]>(() => {
    const hinted = hintedMove(line, state)
    return hinted && state.hint === 2 ? [{ orig: hinted.from, dest: hinted.to, brush: 'blue' }] : []
  }, [state, line])

  /** SAN of the move the player should have found, for feedback after a mistake. */
  const expectedSan = useMemo(() => {
    if (state.phase !== 'failed') return null
    const expected = line.solution[state.ply]
    return expected ? (applyMove(positionAtPly(line, state.ply), expected)?.san ?? null) : null
  }, [state.phase, state.ply, line])

  return {
    state,
    board: {
      fen,
      turnColor,
      check,
      lastMove,
      revision,
      movable,
      highlights,
      shapes,
    },
    pendingPromotion,
    playback,
    expectedSan,
    move,
    promote,
    cancelPromotion,
    showSolution,
    hint,
    giveUp,
  }
}
