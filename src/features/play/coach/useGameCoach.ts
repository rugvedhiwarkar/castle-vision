import { useEffect, useMemo, useRef, useState } from 'react'
import { stockfish, type Score } from '@/features/analysis/engine'
import { markLiveEngineInUse } from '@/features/analysis/engineUse'
import { coachSettingsStore, writerChoice } from '@/features/coach/persistence'
import { createWriter } from '@/features/coach/writers'
import { toPositionEval } from '@/features/games/analyser'
import type { PositionEval } from '@/features/games/model'
import { usePersistentState } from '@/hooks/usePersistentState'
import { isCheckmate } from '@/lib/chess/position'
import { usePreferences } from '@/preferences/usePreferences'
import type { Game, Timeline } from '../game'
import { coachRemarksStore, playSettingsStore } from '../persistence'
import { factsForRemark, judgeLiveMove, mentionableMoves, moverOf, type JudgedMove } from './liveFacts'
import { endingRemark, isKeyMoment, liveRemark } from './liveRemarks'
import { forGame, withJudgedMove, withReworded, type Remark } from './remarks'

/** Stockfish's time per position: quick enough to keep up with play, deep enough to trust. */
const MOVETIME_MS = 700

export interface GameCoachCommentary {
  remarks: readonly Remark[]
  /** His word on the result, once the game is over. */
  ending: string | null
  /** Stockfish is still looking at the latest moves. */
  thinking: boolean
  /** Claude is rewording a remark. */
  rewording: boolean
  /** Why Stockfish could not judge the latest moves, if it failed. */
  failure: string | null
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

/**
 * The coach's live commentary on a game against him. Each move is judged by Stockfish
 * once, in order, while the game goes on; key moments are reworded by Claude when the owner
 * has a key and wants it, and otherwise keep the rule-written remark.
 */
export function useGameCoachCommentary(game: Game, timeline: Timeline): GameCoachCommentary | null {
  const active = game.opponent === 'coach'
  const [stored] = usePersistentState(coachRemarksStore)
  const [{ claudeCommentary }] = usePersistentState(playSettingsStore)
  const [coachSettings] = usePersistentState(coachSettingsStore)
  const choice = useMemo(() => writerChoice(coachSettings), [coachSettings])
  const { engineStrength } = usePreferences().preferences
  const [rewording, setRewording] = useState(0)
  /** A failed pass, for the position it failed on; the next move tries again. */
  const [failure, setFailure] = useState<{ gameId: string; plies: number; message: string } | null>(null)
  /** Evaluations by FEN, so a restarted pass (after the next move arrives) repeats no search. */
  const evals = useRef(new Map<string, PositionEval>())
  /** The last judged move, which the next one needs to recognise a missed punishment. */
  const lastJudged = useRef<{ ply: number; previous: JudgedMove['previous'] } | null>(null)
  /** Claude requests in flight, stopped when the game screen closes. */
  const requests = useRef(new Set<AbortController>())

  const { id: gameId, playerColor } = game
  const plies = game.moves.length
  /** The player asked for written commentary and has an AI key to write it with. */
  const writer = claudeCommentary ? choice : null

  useEffect(() => {
    const pending = requests.current
    return () => pending.forEach((controller) => controller.abort())
  }, [])

  // A new game, or a takeback, trims what he has said to the moves on the board.
  useEffect(() => {
    if (active) coachRemarksStore.set((current) => forGame(current, gameId, plies))
  }, [active, gameId, plies])

  useEffect(() => {
    if (!active) return
    const from = forGame(coachRemarksStore.get(), gameId, plies).judgedPly
    if (from >= plies) return
    const pass = new AbortController()
    const release = markLiveEngineInUse()
    const engine = stockfish[engineStrength]

    const evaluate = async (fen: string): Promise<PositionEval> => {
      const known = evals.current.get(fen)
      if (known) return known
      const analysis = await engine.analyse(fen, {
        limits: { movetime: MOVETIME_MS },
        multiPv: 2,
        signal: pass.signal,
      })
      const evaluation = toPositionEval(analysis)
      evals.current.set(fen, evaluation)
      return evaluation
    }

    const reword = (judged: JudgedMove, text: string) => {
      const controller = new AbortController()
      requests.current.add(controller)
      setRewording((count) => count + 1)
      if (!writer) return
      Promise.all([import('@/features/coach/commentary'), createWriter(writer)])
        .then(([{ writeLiveRemark }, coach]) =>
          writeLiveRemark(coach, {
            facts: factsForRemark(judged.fact),
            remark: text,
            allowedMoves: mentionableMoves(judged.fact),
            signal: controller.signal,
          }),
        )
        .then(
          (reworded) =>
            coachRemarksStore.set((current) => withReworded(current, gameId, judged.fact.ply, reworded)),
          () => {
            // The rule-written remark stays: it is already correct.
          },
        )
        .finally(() => {
          requests.current.delete(controller)
          setRewording((count) => count - 1)
        })
    }

    const run = async () => {
      for (let ply = from + 1; ply <= plies; ply += 1) {
        const fenBefore = timeline.fens[ply - 1]
        const fenAfter = timeline.fens[ply]
        const uci = game.moves[ply - 1]
        if (!fenBefore || !fenAfter || !uci) return
        // One engine, one position at a time, in game order.
        // oxlint-disable-next-line no-await-in-loop
        const before = await evaluate(fenBefore)
        // A mated position has no line to search; its score is known.
        const after: Score = isCheckmate(fenAfter)
          ? { kind: 'mate', moves: 0, winner: moverOf(ply) }
          : // oxlint-disable-next-line no-await-in-loop
            (await evaluate(fenAfter)).score
        const previous = lastJudged.current?.ply === ply - 1 ? lastJudged.current.previous : null
        const judged = judgeLiveMove({ ply, uci, fenBefore, before, after, playerColor, previous })
        if (pass.signal.aborted) return
        if (judged) lastJudged.current = { ply, previous: judged.previous }
        const text = judged && liveRemark(judged.fact)
        coachRemarksStore.set((current) =>
          withJudgedMove(current, gameId, ply, text ? { ply, text, by: 'rules' } : null),
        )
        if (judged && text && writer && isKeyMoment(judged.fact)) reword(judged, text)
      }
    }

    run()
      .catch((error: unknown) => {
        // A newer move restarts the pass; any other failure is shown, and the next move retries.
        if (isAbort(error) || pass.signal.aborted) return
        setFailure({ gameId, plies, message: error instanceof Error ? error.message : String(error) })
      })
      .finally(release)
    return () => {
      pass.abort()
      release()
    }
  }, [active, gameId, plies, timeline, game.moves, playerColor, engineStrength, writer])

  if (!active) return null
  const current = forGame(stored, gameId, plies)
  const failed = failure?.gameId === gameId && failure.plies === plies ? failure.message : null
  return {
    remarks: current.remarks,
    ending: game.outcome ? endingRemark(game.outcome, playerColor) : null,
    thinking: failed === null && current.judgedPly < plies,
    failure: failed,
    rewording: rewording > 0,
  }
}
