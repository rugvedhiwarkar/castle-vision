import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BoardShape, MovableConfig, SquareHighlight } from '@/components/chessboard/Chessboard'
import { useLatest } from '@/hooks/useLatest'
import { applyMove, isInCheck, isPromotion, legalDestinations, sideToMove } from '@/lib/chess/position'
import type { Color, Square } from '@/lib/chess/square'
import { parseUci, toUci, type PromotionPiece, type UciMove } from '@/lib/chess/uci'
import { nextTask } from '@/lib/nextTask'
import { defaultRng, type Rng } from '@/lib/random'
import type { Ending } from '../catalogue'
import { afterPractice, conceptCardsStore, missedPlayout } from '../drills/cards'
import { endgameResultsStore, recordResult } from '../persistence'
import { startingPosition } from '../positions'
import { problemText } from '../problems'
import { browserTablebase } from '../tablebase/browserTablebase'
import { tablebaseMeasure } from '../tablebase/measure'
import type { Tablebase, TablebaseAnswer, TablebaseMove } from '../tablebase/tablebase'
import { chooseDefence, grade, judgeMove, type Grade } from './judge'
import { describeMistake, selfPlayPar } from './playout'
import { finishRemark, mistakeRemark, openingRemark } from './words'
import { countUsage } from '@/features/usage/usage'

/** Pause before the computer's reply, so the player sees their own move land first. */
const DEFENCE_DELAY_MS = 450

type Phase =
  | { kind: 'loading' }
  | { kind: 'player' }
  | { kind: 'thinking' }
  | { kind: 'mistake'; wrong: UciMove; better: TablebaseMove | null }
  | { kind: 'finished'; grade: Grade }
  | { kind: 'error'; message: string }

/** A position with the player to move, as the play-out returns to it after a mistake. */
interface Turn {
  fen: string
  lastMove: UciMove | null
  answer: TablebaseAnswer
  playerMoves: number
}

interface State {
  startFen: string | null
  turn: Turn | null
  /** What the board shows: the player's position, or the position after their move while it is judged. */
  shown: { fen: string; lastMove: UciMove | null } | null
  mistakes: number
  phase: Phase
  /** What Viktor is saying. */
  remark: string
}

const INITIAL: State = {
  startFen: null,
  turn: null,
  shown: null,
  mistakes: 0,
  phase: { kind: 'loading' },
  remark: '',
}

const delay = (ms: number) => new Promise((done) => setTimeout(done, ms))

export interface PlayoutOptions {
  tablebase?: Tablebase
  rng?: Rng
  now?: () => number
}

/** Runs play-outs of `ending`: one position after another, the computer defending perfectly. */
export function usePlayout(
  ending: Ending,
  { tablebase = browserTablebase(), rng = defaultRng, now = Date.now }: PlayoutOptions = {},
) {
  const [state, setState] = useState<State>(INITIAL)
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [revision, setRevision] = useState(0)
  const [par, setPar] = useState<number | null>(null)
  /** Bumped by every new position, so answers for an abandoned one are dropped. */
  const generation = useRef({ value: 0 })
  const parRequest = useRef<Promise<number | null>>(Promise.resolve(null))
  const stateRef = useLatest(state)
  const { goal } = ending

  const analyse = useCallback((fen: string) => tablebase.analyse(fen), [tablebase])

  const measure = useMemo(() => tablebaseMeasure(tablebase, nextTask), [tablebase])

  /** Sets up a position (a new one unless `fen` is given); state changes only once it is ready. */
  const load = useCallback(
    async (current: number, fen: string | undefined, previous: string | undefined) => {
      try {
        const startFen = fen ?? (await startingPosition(ending, rng, measure, previous))
        const answer = await analyse(startFen)
        if (current !== generation.current.value) return
        setState({
          startFen,
          turn: { fen: startFen, lastMove: null, answer, playerMoves: 0 },
          shown: { fen: startFen, lastMove: null },
          mistakes: 0,
          phase: { kind: 'player' },
          remark: openingRemark(ending.method, goal, answer.dtm),
        })
        // Stockfish knows no distances, so a play-out it judges has no par (Solved at best).
        parRequest.current =
          answer.source === 'engine'
            ? Promise.resolve(null)
            : selfPlayPar(startFen, goal, analyse).catch(() => null)
        void parRequest.current.then((value) => {
          if (current === generation.current.value) setPar(value)
        })
      } catch (error) {
        if (current === generation.current.value)
          setState({ ...INITIAL, phase: { kind: 'error', message: problemText(error) } })
      }
    },
    [analyse, ending, goal, measure, rng],
  )

  /** From a button: clear the board at once, then set up the position. */
  const start = useCallback(
    (fen?: string) => {
      const current = ++generation.current.value
      const previous = stateRef.current.startFen ?? undefined
      setPendingPromotion(null)
      setPar(null)
      setState({ ...INITIAL, startFen: fen ?? null })
      void load(current, fen, previous)
    },
    [load, stateRef],
  )

  useEffect(() => {
    const tracker = generation.current
    void load(++tracker.value, undefined, undefined)
    // Leaving the page abandons whatever the position was waiting for.
    return () => {
      tracker.value++
    }
  }, [load])

  const commit = useCallback(
    async (move: UciMove) => {
      const { turn, phase, mistakes } = stateRef.current
      if (!turn || phase.kind !== 'player') return
      const played = applyMove(turn.fen, move)
      if (!played) return
      const current = generation.current.value
      const uci = toUci(move)
      const playerMoves = turn.playerMoves + 1
      setState((previous) => ({
        ...previous,
        shown: { fen: played.fen, lastMove: move },
        phase: { kind: 'thinking' },
      }))
      try {
        const after = await analyse(played.fen)
        if (current !== generation.current.value) return
        const verdict = judgeMove(goal, { uci, fenAfter: played.fen, after, playerMoves })

        if (verdict.kind === 'spoils') {
          const mistake = describeMistake(goal, verdict.reason, turn.answer, played.fen, after)
          setState((previous) => ({
            ...previous,
            mistakes: previous.mistakes + 1,
            phase: {
              kind: 'mistake',
              wrong: move,
              better: mistake.better,
            },
            remark: mistakeRemark(mistake.facts),
          }))
          return
        }

        if (verdict.kind === 'goal') {
          const parValue = await parRequest.current
          if (current !== generation.current.value) return
          const result = grade(goal, mistakes, playerMoves, parValue)
          endgameResultsStore.set((results) => recordResult(results, ending.id, result, now()))
          countUsage('playout-finished', '')
          conceptCardsStore.set((cards) => afterPractice(cards, ending.id, missedPlayout(result), now()))
          setState((previous) => ({
            ...previous,
            turn: previous.turn && { ...previous.turn, playerMoves },
            phase: { kind: 'finished', grade: result },
            remark: finishRemark(goal, result, playerMoves, parValue),
          }))
          return
        }

        const reply = chooseDefence(after, rng)
        const answered = applyMove(played.fen, parseUci(reply.uci))
        if (!answered) throw new Error(`The tablebase's move ${reply.uci} is not legal`)
        await delay(DEFENCE_DELAY_MS)
        const answer = await analyse(answered.fen)
        if (current !== generation.current.value) return
        const lastMove = parseUci(reply.uci)
        setState((previous) => ({
          ...previous,
          turn: { fen: answered.fen, lastMove, answer, playerMoves },
          shown: { fen: answered.fen, lastMove },
          phase: { kind: 'player' },
        }))
      } catch (error) {
        if (current === generation.current.value) {
          setState((previous) => ({ ...previous, phase: { kind: 'error', message: problemText(error) } }))
        }
      }
    },
    [analyse, ending.id, goal, now, rng, stateRef],
  )

  const move = useCallback(
    (from: Square, to: Square) => {
      const { turn, phase } = stateRef.current
      if (!turn || phase.kind !== 'player') return
      if (isPromotion(turn.fen, from, to)) setPendingPromotion({ from, to })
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

  /** After a mistake: back to the position before it. */
  const retry = useCallback(() => {
    setState((previous) =>
      previous.phase.kind === 'mistake' && previous.turn
        ? {
            ...previous,
            shown: { fen: previous.turn.fen, lastMove: previous.turn.lastMove },
            phase: { kind: 'player' },
            remark: 'Your move again.',
          }
        : previous,
    )
  }, [])

  const playerColor: Color = useMemo(
    () => (state.startFen ? sideToMove(state.startFen) : 'white'),
    [state.startFen],
  )

  const shownFen = state.shown?.fen ?? null
  const board = useMemo(() => {
    const { phase, turn } = state
    const highlights = new Map<Square, SquareHighlight>()
    const shapes: BoardShape[] = []
    if (phase.kind === 'mistake') {
      highlights.set(phase.wrong.to, 'wrong')
      if (phase.better) {
        const better = parseUci(phase.better.uci)
        shapes.push({ orig: better.from, dest: better.to, brush: 'green' })
      }
    }
    const movable: MovableConfig | null =
      phase.kind === 'player' && turn && !pendingPromotion
        ? { color: playerColor, dests: legalDestinations(turn.fen) }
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
    phase: state.phase,
    remark: state.remark,
    playerColor,
    playerMoves: state.turn?.playerMoves ?? 0,
    mistakes: state.mistakes,
    par,
    board,
    pendingPromotion,
    move,
    promote,
    cancelPromotion,
    retry,
    /** A fresh position (or another of the fixed ones). */
    next: () => start(),
    /** The same position again, from the start. */
    again: () => start(state.startFen ?? undefined),
  }
}
