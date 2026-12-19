import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { BoardShape, MovableConfig, SquareHighlight } from '@/components/chessboard/Chessboard'
import { afterPractice } from '@/features/cards/conceptCards'
import { maiaEngine } from '@/features/play/engine'
import { chooseMove, MAIA_RATING, thinkingDelayMs } from '@/features/play/maiaPlay'
import { playSettingsStore } from '@/features/play/persistence'
import { useLatest } from '@/hooks/useLatest'
import {
  applyMove,
  INITIAL_FEN,
  isInCheck,
  isPromotion,
  legalDestinations,
  legalMoveCount,
  sansFrom,
  sideToMove,
} from '@/lib/chess/position'
import { opposite, type Color, type Square } from '@/lib/chess/square'
import { parseUci, toUci, type PromotionPiece, type UciMove } from '@/lib/chess/uci'
import { defaultRng, type Rng } from '@/lib/random'
import { CENTRE, readPlacement } from './board'
import { PRINCIPLES, type PrincipleId } from './catalogue'
import { evaluate, type PositionEval } from './engineEval'
import { TOLERANCE_CP } from './judge'
import { principleCardsStore, principleResultsStore, recordResult } from './persistence'
import {
  BLUNDER_CP,
  boutGrade,
  breakCandidates,
  chooseRuleBreak,
  faultsOf,
  isStop,
  judgeBoutMove,
  PLAYOUT_MOVES,
  wantsRuleBreak,
  type BoutGrade,
  type BoutVerdict,
} from './playout'
import { moveFacts } from './rules'
import { blunderStopRemark, ruleNoteRemark, ruleStopRemark } from './words'

type Phase =
  | { kind: 'loading' }
  | { kind: 'player' }
  | { kind: 'checking' }
  | { kind: 'opponent' }
  | { kind: 'stopped'; verdict: BoutVerdict; wrong: UciMove; better: UciMove | null; reply: UciMove | null }
  | { kind: 'finished'; grade: BoutGrade }
  | { kind: 'error'; message: string }

/** The game so far: the position with the player to move, and how it was reached. */
interface Turn {
  fen: string
  lastMove: UciMove | null
  /** The player's moves made so far. */
  playerMoves: number
}

interface State {
  turn: Turn
  shown: { fen: string; lastMove: UciMove | null }
  phase: Phase
  stops: number
  breaks: number
  /** Whether the opponent's last move broke a rule on purpose. */
  baited: boolean
  /** A good move Viktor showed after a stop, drawn until the player moves. */
  suggestion: UciMove | null
  remark: string
}

/**
 * The rules in force when practising `rule`: it and every rule its course taught before it. The
 * Advanced course's rules are about whole positions and leave the judging to the engine, and it
 * does not hold 1200–1800 players to the Foundation's rules of thumb (its waiting moves would
 * break them).
 */
export const rulesInForce = (rule: PrincipleId): PrincipleId[] => {
  const course = PRINCIPLES.find((principle) => principle.id === rule)?.course
  const taught = PRINCIPLES.filter((principle) => principle.course === course)
  const index = taught.findIndex((principle) => principle.id === rule)
  return taught.slice(0, index + 1).map((principle) => principle.id)
}

const delay = (ms: number) => new Promise((done) => setTimeout(done, ms))

const problemText = (error: unknown): string =>
  error instanceof Error ? error.message : 'Something went wrong. Try again.'

const sanOf = (fen: string, uci: string): string => sansFrom(fen, [parseUci(uci)])[0] ?? uci

const hasCentrePawn = (fen: string, color: Color): boolean => {
  const board = readPlacement(fen)
  return CENTRE.some((square) => {
    const piece = board.at(square)
    return piece?.kind === 'p' && piece.color === color
  })
}

/** Maia plays at the player's level; it has no setting below 600. */
const maiaRating = (): number => {
  const rating = playSettingsStore.get().playerRating
  return Math.min(MAIA_RATING.max, Math.max(MAIA_RATING.min, Math.round(rating / 100) * 100))
}

/** What the coach says at the fixed points of a play-out. */
export interface PlayoutWords {
  start: (side: Color) => string
  checkmate: string
  clean: string
  solved: string
  /** The game ended without a mate: stalemate. */
  drawn: string
  gaveUp: string
}

const OPENING_WORDS: PlayoutWords = {
  start: (side) =>
    side === 'white'
      ? 'Twelve moves each. Follow the rules you know, and I’ll stop you if you break one.'
      : 'You have Black. Twelve moves each, and I’ll stop you if you break a rule.',
  checkmate: 'Checkmate! That ends the opening early.',
  clean: 'Twelve moves, and not a rule broken. That’s a clean opening.',
  solved: 'Twelve moves played. You needed a retry or two, and that’s how the rules stick.',
  drawn: 'Stalemate. The game is drawn.',
  gaveUp: 'We’ll stop here. This rule will come back for review, and the next game is a fresh start.',
}

export interface OpeningPlayoutOptions {
  side: Color
  ruleBreaker: boolean
  /** Where the game starts; the initial position by default. */
  startFen?: string
  /** The move that led to `startFen`, shown on the board. */
  startLastMove?: UciMove | null
  /** The player's moves before the game stops. */
  moveLimit?: number
  words?: PlayoutWords
  /** Receives the grade, for a play-out without an opening rule to record it under. */
  onGrade?: (grade: BoutGrade) => void
  /** A move losing more than this (centipawns) stops the game; a blunder of 1.5 pawns by default. */
  stopCp?: number
  rng?: Rng
  now?: () => number
}

const opening = (side: Color, startFen: string, words: PlayoutWords, lastMove: UciMove | null): State => ({
  turn: { fen: startFen, lastMove, playerMoves: 0 },
  shown: { fen: startFen, lastMove },
  phase: { kind: 'loading' },
  stops: 0,
  breaks: 0,
  baited: false,
  suggestion: null,
  remark: words.start(side),
})

/**
 * Plays against Maia at the player's level, with `rule` and the rules before it in force
 * (docs/plans/opening-principles-course.md, "Play-out mode"): by default the first twelve moves.
 * With no rule and a start position it is the middlegame's play-out, where only the engine judges
 * (docs/plans/middlegame-course.md, "Play-out mode").
 */
export function useOpeningPlayout(
  rule: PrincipleId | null,
  {
    side,
    ruleBreaker,
    startFen = INITIAL_FEN,
    startLastMove = null,
    moveLimit = PLAYOUT_MOVES,
    words = OPENING_WORDS,
    onGrade,
    stopCp = BLUNDER_CP,
    rng = defaultRng,
    now = Date.now,
  }: OpeningPlayoutOptions,
) {
  const [state, setState] = useState<State>(() => opening(side, startFen, words, startLastMove))
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [revision, setRevision] = useState(0)
  const stateRef = useLatest(state)
  const onGradeRef = useLatest(onGrade)
  /** Bumped by every new game, so answers for an abandoned one are dropped. */
  const generation = useRef({ value: 0 })
  /** The engine's view of the player's current position, started as soon as it is the player's turn. */
  const before = useRef<Promise<PositionEval> | null>(null)
  const rules = useMemo(() => (rule ? rulesInForce(rule) : []), [rule])
  const engineStatus = useSyncExternalStore(maiaEngine.subscribe, maiaEngine.getStatus, maiaEngine.getStatus)

  const finish = useCallback(
    (grade: BoutGrade, remark: string) => {
      onGradeRef.current?.(grade)
      if (rule) {
        principleResultsStore.set((results) => recordResult(results, rule, grade, now()))
        principleCardsStore.set((cards) => afterPractice(cards, rule, grade === 'missed', now()))
      }
      setState((previous) => ({ ...previous, phase: { kind: 'finished', grade }, remark }))
    },
    [now, onGradeRef, rule],
  )

  /** Maia's reply to the player's move, then the player's turn again. */
  const opponentMove = useCallback(
    async (current: number, fen: string, playerMoves: number) => {
      const rating = maiaRating()
      const analysis = await maiaEngine.analyse(fen, { self: rating, opponent: rating })
      if (current !== generation.current.value) return
      let uci = chooseMove(analysis.moves, 'human', rng)
      let baited = false
      if (ruleBreaker && wantsRuleBreak(stateRef.current.breaks, rng)) {
        const candidates = breakCandidates(
          analysis.moves.flatMap((move) => {
            const after = applyMove(fen, parseUci(move.uci))
            return after
              ? [
                  {
                    uci: move.uci,
                    probability: move.probability,
                    facts: moveFacts(fen, after.fen, parseUci(move.uci)),
                  },
                ]
              : []
          }),
        )
        if (candidates.length > 0) {
          const scoreAfter = async (move: string) => {
            const after = applyMove(fen, parseUci(move))
            return after ? (await evaluate(after.fen)).score : 0
          }
          // The engine is asked one position at a time; it searches one at a time anyway.
          const normal = await scoreAfter(uci)
          const checked: { uci: string; gain: number }[] = []
          for (const candidate of candidates) {
            // oxlint-disable-next-line no-await-in-loop
            checked.push({ uci: candidate.uci, gain: (await scoreAfter(candidate.uci)) - normal })
          }
          const chosen = chooseRuleBreak(checked, rng)
          if (chosen) {
            uci = chosen
            baited = true
          }
        }
      }
      await delay(thinkingDelayMs(playerMoves * 2, rng))
      if (current !== generation.current.value) return
      const move = parseUci(uci)
      const played = applyMove(fen, move)
      if (!played) throw new Error(`Maia's move ${uci} is not legal`)
      if (played.isCheckmate) {
        setState((previous) => ({ ...previous, shown: { fen: played.fen, lastMove: move } }))
        finish('missed', 'Checkmate. That one stings, but now you know the pattern. Let’s play again.')
        return
      }
      if (legalMoveCount(played.fen) === 0) {
        setState((previous) => ({ ...previous, shown: { fen: played.fen, lastMove: move } }))
        finish(boutGrade(stateRef.current.stops, false), words.drawn)
        return
      }
      before.current = evaluate(played.fen)
      setState((previous) => ({
        ...previous,
        turn: { fen: played.fen, lastMove: move, playerMoves },
        shown: { fen: played.fen, lastMove: move },
        phase: { kind: 'player' },
        breaks: previous.breaks + (baited ? 1 : 0),
        baited,
        remark: baited
          ? `I couldn’t resist: ${played.san}. That breaks one of the rules. Can you make me pay for it?`
          : previous.phase.kind === 'opponent'
            ? previous.remark
            : '',
      }))
    },
    [finish, rng, ruleBreaker, stateRef, words.drawn],
  )

  /** Gets the engines ready and makes the first move if it is the opponent's; state changes only after waiting. */
  const begin = useCallback(
    (current: number) =>
      void (async () => {
        try {
          await maiaEngine.load()
          if (current !== generation.current.value) return
          if (sideToMove(startFen) === side) {
            before.current = evaluate(startFen)
            setState((previous) => ({ ...previous, phase: { kind: 'player' } }))
          } else {
            setState((previous) => ({ ...previous, phase: { kind: 'opponent' } }))
            await opponentMove(current, startFen, 0)
          }
        } catch (error) {
          if (current === generation.current.value)
            setState((previous) => ({ ...previous, phase: { kind: 'error', message: problemText(error) } }))
        }
      })(),
    [opponentMove, side, startFen],
  )

  /** From a button: a fresh game. */
  const start = useCallback(() => {
    const current = ++generation.current.value
    setPendingPromotion(null)
    setState(opening(side, startFen, words, startLastMove))
    begin(current)
  }, [begin, side, startFen, startLastMove, words])

  useEffect(() => {
    begin(++generation.current.value)
    const tracker = generation.current
    // Leaving the page abandons whatever the game was waiting for.
    return () => {
      tracker.value++
    }
  }, [begin])

  const commit = useCallback(
    async (move: UciMove) => {
      const { turn, phase, baited } = stateRef.current
      if (phase.kind !== 'player') return
      const played = applyMove(turn.fen, move)
      if (!played) return
      const current = generation.current.value
      const playerMoves = turn.playerMoves + 1
      setState((previous) => ({
        ...previous,
        shown: { fen: played.fen, lastMove: move },
        phase: { kind: 'checking' },
        suggestion: null,
      }))
      try {
        const [evalBefore, evalAfter] = await Promise.all([
          before.current ?? evaluate(turn.fen),
          evaluate(played.fen),
        ])
        if (current !== generation.current.value) return
        const loss = evalBefore.score - -evalAfter.score
        const facts = moveFacts(turn.fen, played.fen, move)
        const verdict = judgeBoutMove(
          faultsOf(rules, {
            facts,
            moveNumber: playerMoves,
            wasInCheck: isInCheck(turn.fen),
            centrePawnAfter: hasCentrePawn(played.fen, side),
          }),
          loss,
          stopCp,
        )

        if (isStop(verdict)) {
          const better = evalBefore.best ? parseUci(evalBefore.best) : null
          const reply = evalAfter.best ? parseUci(evalAfter.best) : null
          setState((previous) => ({
            ...previous,
            stops: previous.stops + 1,
            phase: { kind: 'stopped', verdict, wrong: move, better, reply },
            remark:
              verdict.kind === 'stop-rule'
                ? ruleStopRemark(
                    played.san,
                    verdict.principle,
                    evalBefore.best ? sanOf(turn.fen, evalBefore.best) : null,
                  )
                : blunderStopRemark(
                    played.san,
                    loss,
                    evalAfter.best ? sanOf(played.fen, evalAfter.best) : null,
                  ),
          }))
          return
        }

        const remark =
          verdict.kind === 'note'
            ? ruleNoteRemark(played.san, verdict.principle)
            : baited
              ? loss <= TOLERANCE_CP
                ? 'Well played. That’s how you punish a rule-breaker.'
                : 'You let me off there. Look for the move that makes my mistake hurt.'
              : ''
        const stalemate = !played.isCheckmate && legalMoveCount(played.fen) === 0
        if (played.isCheckmate || stalemate || playerMoves >= moveLimit) {
          const grade = boutGrade(stateRef.current.stops, false)
          finish(
            grade,
            played.isCheckmate
              ? words.checkmate
              : stalemate
                ? words.drawn
                : grade === 'clean'
                  ? words.clean
                  : words.solved,
          )
          setState((previous) => ({ ...previous, turn: { ...previous.turn, playerMoves } }))
          return
        }
        setState((previous) => ({
          ...previous,
          turn: { fen: played.fen, lastMove: move, playerMoves },
          phase: { kind: 'opponent' },
          baited: false,
          remark,
        }))
        await opponentMove(current, played.fen, playerMoves)
      } catch (error) {
        if (current === generation.current.value)
          setState((previous) => ({ ...previous, phase: { kind: 'error', message: problemText(error) } }))
      }
    },
    [finish, moveLimit, opponentMove, rules, side, stateRef, stopCp, words],
  )

  const move = useCallback(
    (from: Square, to: Square) => {
      const { turn, phase } = stateRef.current
      if (phase.kind !== 'player') return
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
    [commit, pendingPromotion],
  )

  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null)
    setRevision((value) => value + 1)
  }, [])

  /** After a stop: back to the position before the move. */
  const retry = useCallback(() => {
    setState((previous) =>
      previous.phase.kind === 'stopped'
        ? {
            ...previous,
            shown: { fen: previous.turn.fen, lastMove: previous.turn.lastMove },
            phase: { kind: 'player' },
            suggestion: null,
            remark: 'Your move again.',
          }
        : previous,
    )
  }, [])

  const giveUp = useCallback(() => {
    if (stateRef.current.phase.kind === 'finished') return
    generation.current.value++
    finish('missed', words.gaveUp)
  }, [finish, stateRef, words.gaveUp])

  const board = useMemo(() => {
    const { phase, turn, shown } = state
    const highlights = new Map<Square, SquareHighlight>()
    const shapes: BoardShape[] = []
    if (phase.kind === 'stopped') {
      highlights.set(phase.wrong.to, 'wrong')
      if (phase.verdict.kind === 'stop-blunder' && phase.reply)
        shapes.push({ orig: phase.reply.from, dest: phase.reply.to, brush: 'red' })
    }
    if (phase.kind === 'player' && state.suggestion)
      shapes.push({ orig: state.suggestion.from, dest: state.suggestion.to, brush: 'green' })
    const movable: MovableConfig | null =
      phase.kind === 'player' && !pendingPromotion
        ? { color: side, dests: legalDestinations(turn.fen) }
        : null
    return {
      fen: shown.fen,
      turnColor: sideToMove(shown.fen),
      check: isInCheck(shown.fen),
      lastMove: shown.lastMove ? ([shown.lastMove.from, shown.lastMove.to] as const) : null,
      movable,
      highlights,
      shapes,
      revision,
    }
  }, [pendingPromotion, revision, side, state])

  /** After a stop, the better move as an arrow, on request. */
  const showBetter = useCallback(() => {
    setState((previous) => {
      if (previous.phase.kind !== 'stopped' || !previous.phase.better) return previous
      const better = previous.phase.better
      return {
        ...previous,
        shown: { fen: previous.turn.fen, lastMove: previous.turn.lastMove },
        phase: { kind: 'player' },
        suggestion: better,
        remark: `Here’s one good move: ${sanOf(previous.turn.fen, toUci(better))}. Play it, or find another that follows the rule.`,
      }
    })
  }, [])

  return {
    phase: state.phase,
    remark: state.remark,
    playerColor: side,
    opponentColor: opposite(side),
    playerMoves: state.turn.playerMoves,
    stops: state.stops,
    rules,
    engineStatus,
    board,
    pendingPromotion,
    move,
    promote,
    cancelPromotion,
    retry,
    showBetter,
    giveUp,
    /** A new game from the start. */
    restart: start,
  }
}
