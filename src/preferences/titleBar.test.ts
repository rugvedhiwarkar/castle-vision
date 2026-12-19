import { describe, expect, it } from 'vitest'
import { averageColor } from './titleBar'

describe('averageColor', () => {
  it('averages the visible pixels', () => {
    expect(averageColor([0, 0, 0, 255, 200, 100, 50, 255])).toBe('#643219')
  })

  it('ignores transparent pixels', () => {
    expect(averageColor([255, 255, 255, 0, 10, 20, 30, 255])).toBe('#0a141e')
  })

  it('has no colour without a visible pixel', () => {
    expect(averageColor([255, 255, 255, 0])).toBeNull()
    expect(averageColor([])).toBeNull()
  })
})
