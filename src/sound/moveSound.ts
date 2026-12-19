import type { SoundKind } from './soundPlayer'

/** Pieces in a FEN's placement field. */
const pieceCount = (fen: string): number => (fen.split(' ')[0] ?? '').replace(/[^a-zA-Z]/g, '').length

/**
 * Which sound a move from `before` to `after` makes: a check rings out over a capture,
 * and a capture (fewer pieces after the move) knocks harder than a quiet move.
 */
export function moveSound(before: string, after: string, check: boolean): SoundKind {
  if (check) return 'check'
  return pieceCount(after) < pieceCount(before) ? 'capture' : 'move'
}
