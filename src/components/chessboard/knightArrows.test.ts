import { describe, expect, it } from 'vitest'
import { knightArrowPath } from './knightArrows'

/** chessground shortens arrows by 10/64 of a square (20/64 when several arrows share a target). */
const MARGIN = 10 / 64

/** A line as chessground draws it: from the origin centre towards (dx, dy), shortened at the head. */
function arrowLine(from: readonly [number, number], dx: number, dy: number, margin = MARGIN) {
  const angle = Math.atan2(dy, dx)
  return [
    from[0],
    from[1],
    from[0] + dx - Math.cos(angle) * margin,
    from[1] + dy - Math.sin(angle) * margin,
  ] as const
}

describe('knightArrowPath', () => {
  it('bends a vertical-first knight move: two squares up, then one across', () => {
    // Screen coordinates: y grows downwards, so "up" is negative.
    expect(knightArrowPath(...arrowLine([0.5, 1.5], 1, -2))).toBe('M0.5 1.5 L0.5 -0.5 L1.3438 -0.5')
  })

  it('bends a horizontal-first knight move: two squares across, then one down', () => {
    expect(knightArrowPath(...arrowLine([-1.5, 0.5], -2, 1))).toBe('M-1.5 0.5 L-3.5 0.5 L-3.5 1.3438')
  })

  it('handles all eight directions and both margins', () => {
    const vectors = [
      [1, 2],
      [2, 1],
      [2, -1],
      [1, -2],
      [-1, -2],
      [-2, -1],
      [-2, 1],
      [-1, 2],
    ] as const
    for (const margin of [10 / 64, 20 / 64]) {
      for (const [dx, dy] of vectors) {
        const path = knightArrowPath(...arrowLine([0.5, 0.5], dx, dy, margin))
        expect(path, `${dx},${dy}`).not.toBeNull()
      }
    }
  })

  it.each([
    ['a diagonal', 1, 1],
    ['a rook move', 0, 3],
    ['a one-square step', 1, 0],
    ['a long diagonal in a knight-like direction', 2, 4],
  ])('leaves %s straight', (_, dx, dy) => {
    expect(knightArrowPath(...arrowLine([0.5, 0.5], dx, dy))).toBeNull()
  })

  it('ignores zero-length and malformed lines', () => {
    expect(knightArrowPath(1, 1, 1, 1)).toBeNull()
    expect(knightArrowPath(Number.NaN, 0, 1, 2)).toBeNull()
  })
})
