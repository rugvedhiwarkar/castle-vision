import { applyMove } from '@/lib/chess/position'
import { parseUci } from '@/lib/chess/uci'
import type { Score } from './engine'

/**
 * Lichess's centipawn-to-winning-chances curve, fitted to real games: a small advantage
 * matters more than the same step in an already won position.
 */
const WIN_CURVE = 0.003_682_08

/** White's winning chances from -1 (lost) to 1 (won). */
export function winningChances(score: Score): number {
  if (score.kind === 'mate') return score.winner === 'white' ? 1 : -1
  return 2 / (1 + Math.exp(-WIN_CURVE * score.value)) - 1
}

/** The share of the evaluation bar that is White's, 0–100. */
export const whiteBarPercent = (score: Score): number => 50 + 50 * winningChances(score)

/** "+0.34", "−1.20", "0.00", "#3" (White mates) or "#−3" (Black mates). */
export function formatScore(score: Score): string {
  if (score.kind === 'mate') return `#${score.winner === 'black' ? '−' : ''}${score.moves}`
  const pawns = score.value / 100
  if (Math.abs(pawns) < 0.005) return '0.00'
  return `${pawns > 0 ? '+' : '−'}${Math.abs(pawns).toFixed(2)}`
}

/**
 * An engine line as numbered SAN ("12. Nf3 Nc6 13. Bb5" or "12… Nc6 13. Bb5"), cut to
 * `limit` moves. Stops early at a move that is not legal in the position.
 */
export function formatLine(fen: string, pv: readonly string[], limit = Number.POSITIVE_INFINITY): string {
  const parts: string[] = []
  let position = fen
  for (const uci of pv.slice(0, limit)) {
    const [, side = 'w', , , , fullmove = '1'] = position.split(' ')
    let move
    try {
      move = parseUci(uci)
    } catch {
      break
    }
    const applied = applyMove(position, move)
    if (!applied) break
    if (side === 'w') parts.push(`${fullmove}. ${applied.san}`)
    else parts.push(parts.length === 0 ? `${fullmove}… ${applied.san}` : applied.san)
    position = applied.fen
  }
  return parts.join(' ')
}
