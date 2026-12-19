import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { MovableConfig } from '@/components/chessboard/Chessboard'
import { focusKind, isNextKey } from '@/hooks/nextKey'
import { useHotkeys } from '@/hooks/useHotkeys'
import { isPromotion, legalDestinations } from '@/lib/chess/position'
import type { Square } from '@/lib/chess/square'
import type { UciMove } from '@/lib/chess/uci'
import {
  assess,
  currentGrade,
  drillBoard,
  drillReducer,
  initialDrillState,
  type DrillAction,
  type DrillItem,
  type DrillState,
} from './drill'
import { memoryStore } from './persistence'
import { review } from './srs'

/** How long an answered card stays on screen before the next one. */
const ADVANCE_MS = { correct: 700, again: 1_600 } as const

const systemClock = () => performance.now()

/**
 * Runs a drill over `items`. With `record`, each first answer is saved to the move's
 * memory; without it (practice), the schedule is left untouched.
 */
export function useDrill(items: readonly DrillItem[], record: boolean, now: () => number = systemClock) {
  const [state, dispatch] = useReducer(
    (current: DrillState, action: DrillAction) => drillReducer(items, current, action),
    items,
    initialDrillState,
  )
  /** Bumped to snap the board back after a wrong move. */
  const [revision, setRevision] = useState(0)
  /** When the current position appeared, for thinking time. */
  const shownAt = useRef(0)
  const item = items[state.index]
  const grade = currentGrade(items, state)
  const board = useMemo(() => drillBoard(items, state), [items, state])

  useEffect(() => {
    shownAt.current = now()
  }, [now])

  const next = useCallback(() => {
    shownAt.current = now()
    dispatch({ type: 'next' })
  }, [now])

  useEffect(() => {
    if (state.phase !== 'answered') return
    const id = window.setTimeout(next, grade === 'again' ? ADVANCE_MS.again : ADVANCE_MS.correct)
    return () => window.clearTimeout(id)
  }, [state.phase, grade, next])

  const play = useCallback(
    (from: Square, to: Square) => {
      if (!item) return
      const expected = item.card.uci
      const promotion = isPromotion(item.card.fen, from, to) ? (expected.promotion ?? 'q') : undefined
      const move: UciMove = promotion ? { from, to, promotion } : { from, to }
      const ms = now() - shownAt.current
      const outcome = assess(items, state, move, ms)
      if (!outcome) return
      if (!outcome.correct) setRevision((value) => value + 1)
      if (record && outcome.grade) {
        const reviewed = review(memoryStore.get()[item.card.id], outcome.grade, Date.now())
        memoryStore.set((book) => ({ ...book, [item.card.id]: reviewed }))
      }
      dispatch({ type: 'answer', move, ms })
    },
    [item, items, state, record, now],
  )

  const hint = useCallback(() => dispatch({ type: 'hint' }), [])

  useHotkeys((event) => {
    if (isNextKey(event.key, focusKind(event.target)) && state.phase === 'answered') {
      event.preventDefault()
      next()
    } else if (event.key.toLowerCase() === 'h') {
      hint()
    }
  })

  const fen = board?.fen
  const answering = state.phase === 'ask' || state.phase === 'reveal'
  const movable = useMemo<MovableConfig | null>(
    () => (answering && fen && item ? { color: item.side, dests: legalDestinations(fen) } : null),
    [answering, fen, item],
  )

  return { state, item, grade, board, movable, revision, play, hint, next }
}
