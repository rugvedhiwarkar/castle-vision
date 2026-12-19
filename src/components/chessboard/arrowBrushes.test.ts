import { describe, expect, it } from 'vitest'
import { arrowBrushes } from './arrowBrushes'

describe('arrowBrushes', () => {
  it('styles the default brush with the chosen colour and every brush with opacity and width', () => {
    const brushes = arrowBrushes({ color: '#E2B714', opacity: 0.6, thickness: 14 })
    expect(brushes.green).toEqual({ key: 'ge2b714o60w14', color: '#E2B714', opacity: 0.6, lineWidth: 14 })
    for (const brush of Object.values(brushes)) {
      expect(brush).toMatchObject({ opacity: 0.6, lineWidth: 14 })
    }
  })

  it('changes marker keys whenever the style changes', () => {
    const a = arrowBrushes({ color: '#15781b', opacity: 0.8, thickness: 10 })
    const b = arrowBrushes({ color: '#15781b', opacity: 0.8, thickness: 11 })
    const c = arrowBrushes({ color: '#15781b', opacity: 0.75, thickness: 10 })
    expect(new Set([a.green.key, b.green.key, c.green.key]).size).toBe(3)
    expect(new Set(Object.values(a).map((brush) => brush.key)).size).toBe(6)
  })
})
