import { useCallback, useMemo, useState } from 'react'
import { isPromotion } from '@/lib/chess/position'
import type { Square } from '@/lib/chess/square'
import type { PromotionPiece } from '@/lib/chess/uci'
import { runBoard, runReducer, startRun, type BasicsAnswer, type RunAction } from './run'
import type { BasicsExercise } from './exercises'

export interface BasicsRunOptions {
  /** Called once, when the last exercise is answered. */
  onFinish?: (answers: readonly BasicsAnswer[]) => void
}

/** Runs the beginners' exercises one after another. Remount (with a `key`) for a new session. */
export function useBasicsRun(queue: readonly BasicsExercise[], { onFinish }: BasicsRunOptions = {}) {
  const [state, setState] = useState(() => startRun(queue))
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [revision, setRevision] = useState(0)
  const exercise = queue[state.index]

  const act = useCallback(
    (action: RunAction) => {
      const next = runReducer(queue, state, action)
      if (next === state) {
        // A refused move must snap back on the board.
        if (action.type === 'move') setRevision((value) => value + 1)
        return
      }
      setState(next)
      if (next.answers.length === queue.length && state.answers.length < queue.length)
        onFinish?.(next.answers)
    },
    [onFinish, queue, state],
  )

  const move = useCallback(
    (from: Square, to: Square) => {
      if (exercise?.kind === 'move' && isPromotion(exercise.fen, from, to)) setPendingPromotion({ from, to })
      else act({ type: 'move', move: { from, to } })
    },
    [act, exercise],
  )

  const promote = useCallback(
    (piece: PromotionPiece) => {
      if (!pendingPromotion) return
      setPendingPromotion(null)
      act({ type: 'move', move: { ...pendingPromotion, promotion: piece } })
    },
    [act, pendingPromotion],
  )

  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null)
    setRevision((value) => value + 1)
  }, [])

  const board = useMemo(() => (exercise ? runBoard(exercise, state) : null), [exercise, state])

  return {
    exercise,
    index: state.index,
    total: queue.length,
    phase: state.phase,
    moves: state.moves,
    tapped: state.tapped,
    answers: state.answers,
    board,
    revision,
    pendingPromotion,
    act,
    move,
    promote,
    cancelPromotion,
  }
}

export type BasicsRun = ReturnType<typeof useBasicsRun>
