import { describe, expect, it } from 'vitest'
import { backgroundScale, backgroundTargetEdge } from './backgroundImage'

describe('background image sizing', () => {
  it('targets at least 4K, more for a bigger screen', () => {
    expect(backgroundTargetEdge({ width: 1536, height: 864 }, 1.25)).toBe(3840)
    expect(backgroundTargetEdge({ width: 2560, height: 1440 }, 2)).toBe(5120)
  })

  it('keeps pictures that are not larger than needed', () => {
    expect(backgroundScale({ width: 3000, height: 2000 }, 3840)).toBe(1)
    expect(backgroundScale({ width: 6000, height: 3375 }, 3840)).toBe(1)
  })

  it('scales a huge picture so its shorter side still covers the target', () => {
    const scale = backgroundScale({ width: 20_000, height: 11_250 }, 3840)
    expect(scale).toBeCloseTo(3840 / 11_250)
    // A panorama keeps enough height to fill a tall screen.
    expect(5000 * backgroundScale({ width: 30_000, height: 5000 }, 3840)).toBeCloseTo(3840)
  })
})
