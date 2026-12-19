import { useCallback, useMemo, useState } from 'react'
import type { BoardShape, MovableConfig, SquareHighlight } from '@/components/chessboard/Chessboard'
import {
  applyMove,
  isInCheck,
  isPromotion,
  legalDestinations,
  sansFrom,
  sideToMove,
} from '@/lib/chess/position'
import type { Square } from '@/lib/chess/square'
import { parseUci, toUci, type PromotionPiece, type UciMove } from '@/lib/chess/uci'

/**
 * A run of "find the move" exercises, judged at once from stored engine scores. The courses bring
 * their own judging and words (`ExerciseRules`); the run, the board and the hint are shared.
 */

export type ScoredOutcome = 'right' | 'playable' | 'miss'

export interface ScoredExercise {
  id: string
  fen: string
  /** The move that led here (UCI), shown on the board. */
  lastMove?: string
}

export interface ScoredVerdict {
  kind: ScoredOutcome
}

export interface ExerciseRules<E extends ScoredExercise, V extends ScoredVerdict> {
  judge(exercise: E, uci: string): V
  /** The move to show after anything but a right answer. */
  rightMove(exercise: E): string | undefined
  hintSquares(exercise: E): readonly Square[]
  remark(words: {
    exercise: E
    verdict: V
    /** The move played and the one shown instead, in SAN. */
    played: string
    shown: string | null
    helped: boolean
  }): string
  /** What to draw on the position after the answer, besides the right move. */
  answerShapes?(exercise: E, played: UciMove): readonly BoardShape[]
}

/** One answered exercise, as the summary lists it. */
export interface ScoredAnswer<E, V> {
  exercise: E
  verdict: V
  outcome: ScoredOutcome
}

export type RunPhase<V> =
  | { kind: 'player' }
  | {
      kind: 'answered'
      verdict: V
      outcome: ScoredOutcome
      played: UciMove
      shown: UciMove | null
    }
  | { kind: 'finished' }

interface State<E, V> {
  index: number
  phase: RunPhase<V>
  hinted: boolean
  remark: string
  answers: readonly ScoredAnswer<E, V>[]
}

export interface ScoredRunOptions<E, V> {
  /** Called once per answer, e.g. to grade a review card. */
  onAnswer?: (answer: ScoredAnswer<E, V>) => void
  /** Called when the last exercise is answered. */
  onFinish?: (answers: readonly ScoredAnswer<E, V>[]) => void
}

/** What the exercise counts as: any help turns it into a miss, as in puzzles. */
export const outcomeOf = (verdict: ScoredVerdict, helped: boolean): ScoredOutcome =>
  helped ? 'miss' : verdict.kind

const san = (fen: string, move: UciMove): string => sansFrom(fen, [move])[0] ?? toUci(move)

/** Runs exercises one after another. Remount (with a `key`) for a new session. */
export function useScoredRun<E extends ScoredExercise, V extends ScoredVerdict>(
  queue: readonly E[],
  rules: ExerciseRules<E, V>,
  { onAnswer, onFinish }: ScoredRunOptions<E, V> = {},
) {
  const [state, setState] = useState<State<E, V>>({
    index: 0,
    phase: queue.length === 0 ? { kind: 'finished' } : { kind: 'player' },
    hinted: false,
    remark: '',
    answers: [],
  })
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [revision, setRevision] = useState(0)
  const exercise = queue[state.index]

  const commit = useCallback(
    (move: UciMove) => {
      if (!exercise || state.phase.kind !== 'player') return
      const uci = toUci(move)
      const verdict = rules.judge(exercise, uci)
      const outcome = outcomeOf(verdict, state.hinted)
      const rightMove = rules.rightMove(exercise)
      const shown = verdict.kind === 'right' || !rightMove ? null : parseUci(rightMove)
      const answer = { exercise, verdict, outcome }
      const answers = [...state.answers, answer]
      setState({
        ...state,
        answers,
        phase: { kind: 'answered', verdict, outcome, played: move, shown },
        remark: rules.remark({
          exercise,
          verdict,
          played: san(exercise.fen, move),
          shown: shown ? san(exercise.fen, shown) : null,
          helped: state.hinted,
        }),
      })
      onAnswer?.(answer)
      if (answers.length === queue.length) onFinish?.(answers)
    },
    [exercise, onAnswer, onFinish, queue.length, rules, state],
  )

  const move = useCallback(
    (from: Square, to: Square) => {
      if (!exercise || state.phase.kind !== 'player') return
      if (isPromotion(exercise.fen, from, to)) setPendingPromotion({ from, to })
      else commit({ from, to })
    },
    [commit, exercise, state.phase.kind],
  )

  const promote = useCallback(
    (piece: PromotionPiece) => {
      if (!pendingPromotion) return
      setPendingPromotion(null)
      commit({ ...pendingPromotion, promotion: piece })
    },
    [commit, pendingPromotion],
  )

  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null)
    setRevision((value) => value + 1)
  }, [])

  /** Lights up what the exercise is about. Any hint makes it count as a miss. */
  const hint = useCallback(() => {
    setState((previous) => (previous.phase.kind === 'player' ? { ...previous, hinted: true } : previous))
  }, [])

  /** On to the next exercise, or the summary after the last. */
  const next = useCallback(() => {
    setPendingPromotion(null)
    setState((previous) =>
      previous.index + 1 >= queue.length
        ? { ...previous, phase: { kind: 'finished' } }
        : { ...previous, index: previous.index + 1, phase: { kind: 'player' }, hinted: false, remark: '' },
    )
  }, [queue.length])

  const board = useMemo(() => {
    if (!exercise) return null
    const { phase } = state
    const highlights = new Map<Square, SquareHighlight>()
    const shapes: BoardShape[] = []
    let fen = exercise.fen
    let lastMove: UciMove | null = exercise.lastMove ? parseUci(exercise.lastMove) : null
    if (phase.kind === 'player' && state.hinted) {
      for (const square of rules.hintSquares(exercise)) highlights.set(square, 'hint')
    }
    if (phase.kind === 'answered') {
      fen = applyMove(exercise.fen, phase.played)?.fen ?? exercise.fen
      lastMove = phase.played
      highlights.set(phase.played.to, phase.outcome === 'miss' ? 'wrong' : 'correct')
      if (phase.shown) shapes.push({ orig: phase.shown.from, dest: phase.shown.to, brush: 'green' })
      shapes.push(...(rules.answerShapes?.(exercise, phase.played) ?? []))
    }
    const playerColor = sideToMove(exercise.fen)
    const movable: MovableConfig | null =
      phase.kind === 'player' && !pendingPromotion
        ? { color: playerColor, dests: legalDestinations(exercise.fen) }
        : null
    return {
      fen,
      turnColor: sideToMove(fen),
      check: isInCheck(fen),
      lastMove: lastMove ? ([lastMove.from, lastMove.to] as const) : null,
      movable,
      highlights,
      shapes,
      revision,
    }
  }, [exercise, pendingPromotion, revision, rules, state])

  return {
    exercise,
    index: state.index,
    total: queue.length,
    phase: state.phase,
    hinted: state.hinted,
    remark: state.remark,
    answers: state.answers,
    playerColor: exercise ? sideToMove(exercise.fen) : ('white' as const),
    board,
    pendingPromotion,
    move,
    promote,
    cancelPromotion,
    hint,
    next,
  }
}

export type ScoredRun<E extends ScoredExercise, V extends ScoredVerdict> = ReturnType<
  typeof useScoredRun<E, V>
>
