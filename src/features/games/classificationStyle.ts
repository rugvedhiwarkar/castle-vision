import type { Classification } from './classification'

/**
 * How each mark looks: a symbol on a coloured disc, shared by the move list, the summary
 * and the board. The palette is the app's own; every disc keeps its symbol readable.
 */
export interface MarkStyle {
  symbol: string
  background: string
  foreground: string
}

const LIGHT = '#ffffff'
const DARK = '#1a1a1a'

export const MARK_STYLES: Readonly<Record<Classification, MarkStyle>> = {
  brilliant: { symbol: '!!', background: '#7c3aed', foreground: LIGHT },
  great: { symbol: '!', background: '#2563eb', foreground: LIGHT },
  best: { symbol: '★', background: '#15803d', foreground: LIGHT },
  excellent: { symbol: '✓', background: '#3fae6a', foreground: DARK },
  good: { symbol: '✓', background: '#8fb59c', foreground: DARK },
  book: { symbol: '≡', background: '#a07850', foreground: LIGHT },
  forced: { symbol: '→', background: '#6b7280', foreground: LIGHT },
  inaccuracy: { symbol: '?!', background: '#e8b923', foreground: DARK },
  mistake: { symbol: '?', background: '#ef8a2c', foreground: DARK },
  miss: { symbol: '✕', background: '#db2777', foreground: LIGHT },
  blunder: { symbol: '??', background: '#d32f2f', foreground: LIGHT },
}

/** The mark as an SVG badge for a board square (chessground draws it in a 100×100 box). */
export function markSvg(mark: Classification): string {
  const { symbol, background, foreground } = MARK_STYLES[mark]
  const size = symbol.length > 1 ? 15 : 19
  return `<g><circle cx="80" cy="20" r="17" fill="${background}" stroke="#00000040" stroke-width="2"/><text x="80" y="20" fill="${foreground}" font-family="system-ui, sans-serif" font-weight="800" font-size="${size}" text-anchor="middle" dominant-baseline="central">${symbol}</text></g>`
}
