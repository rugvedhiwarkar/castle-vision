import { useCallback, useMemo, useState } from 'react'
import { Chessboard, type BoardShape, type MovableConfig } from '@/components/chessboard/Chessboard'
import { Button } from '@/components/ui/Button'
import { applyMove, isInCheck, isPromotion, legalDestinations, sideToMove } from '@/lib/chess/position'
import type { Square } from '@/lib/chess/square'
import styles from './PreferencesPage.module.css'

/** Italian Game after 3.Bc4: a familiar, piece-rich position for judging a theme. */
const PREVIEW_FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3'
const PREVIEW_LAST_MOVE = ['f1', 'c4'] as const satisfies readonly [Square, Square]

/** Sample arrows: a knight move (drawn as an L) in the default colour, and a Shift-arrow. */
const SAMPLE_ARROWS: readonly BoardShape[] = [
  { orig: 'g8', dest: 'f6' },
  { orig: 'c4', dest: 'f7', brush: 'red' },
]

/** A playable board (both sides) that reflects preference changes immediately. */
export function PreviewBoard() {
  const [position, setPosition] = useState<{ fen: string; lastMove: readonly [Square, Square] }>({
    fen: PREVIEW_FEN,
    lastMove: PREVIEW_LAST_MOVE,
  })

  const movable = useMemo<MovableConfig>(
    () => ({ color: sideToMove(position.fen), dests: legalDestinations(position.fen) }),
    [position.fen],
  )

  const onMove = useCallback(
    (from: Square, to: Square) =>
      setPosition((current) => {
        const promotion = isPromotion(current.fen, from, to) ? 'q' : undefined
        const next = applyMove(current.fen, { from, to, promotion })
        return next ? { fen: next.fen, lastMove: [from, to] } : current
      }),
    [],
  )

  return (
    <div className={styles.preview}>
      <Chessboard
        fen={position.fen}
        orientation="white"
        turnColor={movable.color}
        check={isInCheck(position.fen)}
        lastMove={position.lastMove}
        movable={movable}
        onMove={onMove}
        shapes={position.fen === PREVIEW_FEN ? SAMPLE_ARROWS : undefined}
        label="Preview board"
      />
      <div className={styles.previewFooter}>
        <span>Make moves or right-click and drag to draw arrows.</span>
        <Button onClick={() => setPosition({ fen: PREVIEW_FEN, lastMove: PREVIEW_LAST_MOVE })}>Reset</Button>
      </div>
    </div>
  )
}
