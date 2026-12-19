import { useEffect, useRef } from 'react'
import type { Color } from '@/lib/chess/square'
import { PROMOTION_PIECES, type PromotionPiece } from '@/lib/chess/uci'
import styles from './PromotionPicker.module.css'

const NAMES: Record<PromotionPiece, string> = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }

interface PromotionPickerProps {
  color: Color
  onSelect: (piece: PromotionPiece) => void
  onCancel: () => void
}

/** Modal piece chooser shown over the board when a pawn promotes; uses the player's piece set. */
export function PromotionPicker({ color, onSelect, onCancel }: PromotionPickerProps) {
  const firstButton = useRef<HTMLButtonElement>(null)
  const prefix = color === 'white' ? 'w' : 'b'

  useEffect(() => {
    firstButton.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onCancel])

  return (
    <div className={styles.backdrop} onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose promotion piece"
        className={styles.dialog}
        onClick={(event) => event.stopPropagation()}
      >
        {PROMOTION_PIECES.map((piece, index) => (
          <button
            key={piece}
            ref={index === 0 ? firstButton : undefined}
            type="button"
            className={styles.piece}
            aria-label={NAMES[piece]}
            style={{ backgroundImage: `var(--piece-${prefix}${piece.toUpperCase()})` }}
            onClick={() => onSelect(piece)}
          />
        ))}
      </div>
    </div>
  )
}
