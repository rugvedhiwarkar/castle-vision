import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BoardShape, MovableConfig, SquareHighlight } from '@/components/chessboard/Chessboard'
import { useLatest } from '@/hooks/useLatest'
import { applyMove, isInCheck, isPromotion, legalDestinations, sideToMove } from '@/lib/chess/position'
import type { Square } from '@/lib/chess/square'
import { parseUci, toUci, type PromotionPiece, type UciMove } from '@/lib/chess/uci'
import { nextTask } from '@/lib/nextTask'
import { defaultRng, type Rng } from '@/lib/random'
import type { Ending } from '../catalogue'
import { judgeMove } from '../playout/judge'
import { describeMistake } from '../playout/playout'
import { drillRemark } from '../playout/words'
import { problemText } from '../problems'
import { browserTablebase } from '../tablebase/browserTablebase'
import { tablebaseMeasure } from '../tablebase/measure'
import type { Tablebase, TablebaseAnswer } from '../tablebase/tablebase'
import { bestDrillMove, drillPosition, judgeDrillMove, type DrillVerdict } from './drills'

/** One answered drill, as the session summary lists it. */
export interface DrillAnswer {
  ending: Ending
  verdict: DrillVerdict
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'player' }
  | { kind: 'judging' }
  | { kind: 'answered'; verdict: DrillVerdict; played: UciMove; best: UciMove | null }
  | { kind: 'finished' }
  | { kind: 'error'; message: string }

interface State {
  index: number
  fen: string | null
  answer: TablebaseAnswer | null
  shown: { fen: string; lastMove: UciMove | null } | null
  phase: Phase
  remark: string
  answers: readonly DrillAnswer[]
}

export interface DrillRunOptions {
  /** Called once per answer, e.g. to grade a review card. */
  onAnswer?: (answer: DrillAnswer) => void
  /** Called when the last drill is answered. */
  onFinish?: (answers: readonly DrillAnswer[]) => void
  tablebase?: Tablebase
  rng?: Rng
}

/**
 * Runs drills one after another, one per entry of `queue`: a fresh position of that ending,
 * one move to find, Viktor's word on it. Remount (with a `key`) for a new session.
 */
export function useDrillRun(
  queue: readonly Ending[],
  { onAnswer, onFinish, tablebase = browserTablebase(), rng = defaultRng }: DrillRunOptions = {},
) {
  const [state, setState] = useState<State>({
    index: 0,
    fen: null,
    answer: null,
    shown: null,
    phase: queue.length === 0 ? { kind: 'finished' } : { kind: 'loading' },
    remark: '',
    answers: [],
  })
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [revision, setRevision] = useState(0)
  /** Bumped for every drill, so answers for an abandoned one are dropped. */
  const generation = useRef({ value: 0 })
  const stateRef = useLatest(state)
  const onAnswerRef = useLatest(onAnswer)
  const onFinishRef = useLatest(onFinish)
  const analyse = useCallback((fen: string) => tablebase.analyse(fen), [tablebase])
  // Choosing a drill can analyse dozens of positions; the page repaints between them.
  const searchAnalyse = useCallback(
    async (fen: string) => {
      await nextTask()
      return tablebase.analyse(fen)
    },
    [tablebase],
  )
  const measure = useMemo(() => tablebaseMeasure(tablebase, nextTask), [tablebase])
  const ending = queue[state.index]

  const load = useCallback(
    async (current: number, index: number) => {
      const next = queue[index]
      if (!next) return
      try {
        const fen = await drillPosition(next, rng, measure, searchAnalyse)
        const answer = await analyse(fen)
        if (current !== generation.current.value) return
        setState((previous) => ({
          ...previous,
          index,
          fen,
          answer,
          shown: { fen, lastMove: null },
          phase: { kind: 'player' },
          remark: '',
        }))
      } catch (error) {
        if (current === generation.current.value) {
          setState((previous) => ({ ...previous, phase: { kind: 'error', message: problemText(error) } }))
        }
      }
    },
    [analyse, measure, queue, rng, searchAnalyse],
  )

  useEffect(() => {
    const tracker = generation.current
    void load(++tracker.value, 0)
    return () => {
      tracker.value++
    }
  }, [load])

  const commit = useCallback(
    async (move: UciMove) => {
      const { fen, answer, phase, answers } = stateRef.current
      if (!ending || !fen || !answer || phase.kind !== 'player') return
      const played = applyMove(fen, move)
      if (!played) return
      const current = generation.current.value
      const uci = toUci(move)
      setState((previous) => ({
        ...previous,
        shown: { fen: played.fen, lastMove: move },
        phase: { kind: 'judging' },
      }))
      try {
        const verdict = judgeDrillMove(ending.goal, answer, uci)
        const best = bestDrillMove(ending.goal, answer)
        let mistake = null
        if (verdict.kind === 'spoils') {
          const after = await analyse(played.fen)
          if (current !== generation.current.value) return
          const judged = judgeMove(ending.goal, { uci, fenAfter: played.fen, after, playerMoves: 1 })
          const reason = judged.kind === 'spoils' ? judged.reason : 'draw'
          mistake = describeMistake(ending.goal, reason, answer, played.fen, after).facts
        }
        const answered = { ending, verdict }
        onAnswerRef.current?.(answered)
        const all = [...answers, answered]
        setState((previous) => ({
          ...previous,
          answers: all,
          phase: { kind: 'answered', verdict, played: move, best: best ? parseUci(best.uci) : null },
          remark: drillRemark({ verdict, goal: ending.goal, best: best?.san ?? null, mistake }),
        }))
        if (all.length === queue.length) onFinishRef.current?.(all)
      } catch (error) {
        if (current === generation.current.value) {
          setState((previous) => ({ ...previous, phase: { kind: 'error', message: problemText(error) } }))
        }
      }
    },
    [analyse, ending, onAnswerRef, onFinishRef, queue.length, stateRef],
  )

  const move = useCallback(
    (from: Square, to: Square) => {
      const { fen, phase } = stateRef.current
      if (!fen || phase.kind !== 'player') return
      if (isPromotion(fen, from, to)) setPendingPromotion({ from, to })
      else void commit({ from, to })
    },
    [commit, stateRef],
  )

  const promote = useCallback(
    (piece: PromotionPiece) => {
      if (!pendingPromotion) return
      setPendingPromotion(null)
      void commit({ ...pendingPromotion, promotion: piece })
    },
    [pendingPromotion, commit],
  )

  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null)
    setRevision((value) => value + 1)
  }, [])

  /** On to the next drill, or the summary after the last; after an error, the same drill again. */
  const next = useCallback(() => {
    const { index, phase } = stateRef.current
    const nextIndex = phase.kind === 'error' ? index : index + 1
    if (nextIndex >= queue.length) {
      setState((previous) => ({ ...previous, phase: { kind: 'finished' } }))
      return
    }
    const current = ++generation.current.value
    setPendingPromotion(null)
    setState((previous) => ({
      ...previous,
      index: nextIndex,
      shown: null,
      phase: { kind: 'loading' },
      remark: '',
    }))
    void load(current, nextIndex)
  }, [load, queue.length, stateRef])

  const playerColor = state.fen ? sideToMove(state.fen) : 'white'
  const shownFen = state.shown?.fen ?? null
  const board = useMemo(() => {
    const { phase } = state
    const highlights = new Map<Square, SquareHighlight>()
    const shapes: BoardShape[] = []
    if (phase.kind === 'answered') {
      const right = phase.verdict.kind === 'best' || phase.verdict.kind === 'slower'
      highlights.set(phase.played.to, right ? 'correct' : 'wrong')
      if (phase.best && phase.verdict.kind !== 'best') {
        shapes.push({ orig: phase.best.from, dest: phase.best.to, brush: 'green' })
      }
    }
    const movable: MovableConfig | null =
      phase.kind === 'player' && state.fen && !pendingPromotion
        ? { color: playerColor, dests: legalDestinations(state.fen) }
        : null
    const lastMove = state.shown?.lastMove
    return {
      fen: shownFen,
      turnColor: shownFen ? sideToMove(shownFen) : playerColor,
      check: shownFen ? isInCheck(shownFen) : false,
      lastMove: lastMove ? ([lastMove.from, lastMove.to] as const) : null,
      movable,
      highlights,
      shapes,
      revision,
    }
  }, [state, shownFen, pendingPromotion, playerColor, revision])

  return {
    ending,
    index: state.index,
    total: queue.length,
    phase: state.phase,
    remark: state.remark,
    answers: state.answers,
    playerColor,
    board,
    pendingPromotion,
    move,
    promote,
    cancelPromotion,
    next,
  }
}
