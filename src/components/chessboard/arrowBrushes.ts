import type { DrawBrush, DrawBrushes } from 'chessground/draw'

export interface ArrowStyle {
  /** Colour of the default (unmodified) arrow. */
  color: string
  /** 0–1. */
  opacity: number
  /** chessground line width, in 64ths of a square. */
  thickness: number
}

/** The colours of the held keys (see drawColours): Shift, Alt, Alt+Shift, Ctrl, Alt+Ctrl. */
const MODIFIER_COLORS = {
  red: '#882020',
  blue: '#003088',
  yellow: '#e68f00',
  purple: '#6a3db8',
  pink: '#c0337f',
} as const

/**
 * The six drawing brushes styled from the player's arrow preferences. Each key encodes
 * the full style because chessground caches arrowhead markers by key; a stale key
 * would keep the old colour or size on arrowheads.
 */
export function arrowBrushes({
  color,
  opacity,
  thickness,
}: ArrowStyle): Pick<DrawBrushes, 'green' | 'red' | 'blue' | 'yellow'> &
  Record<'purple' | 'pink', DrawBrush> {
  const brush = (base: string, hex: string) => ({
    key: `${base}${hex.replace('#', '').toLowerCase()}o${Math.round(opacity * 100)}w${thickness}`,
    color: hex,
    opacity,
    lineWidth: thickness,
  })
  return {
    green: brush('g', color),
    red: brush('r', MODIFIER_COLORS.red),
    blue: brush('b', MODIFIER_COLORS.blue),
    yellow: brush('y', MODIFIER_COLORS.yellow),
    purple: brush('p', MODIFIER_COLORS.purple),
    pink: brush('k', MODIFIER_COLORS.pink),
  }
}
