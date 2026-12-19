import { describe, expect, it } from 'vitest'
import { fittedBackgroundSize, pictureRect } from './backgroundFit'

describe('fittedBackgroundSize', () => {
  it('shows a picture pixel for pixel when it fits', () => {
    // 1920×1080 on a 125% screen is 1536×864 CSS pixels.
    expect(fittedBackgroundSize({ width: 1920, height: 1080 }, { width: 1600, height: 900 }, 1.25)).toEqual({
      width: 1536,
      height: 864,
    })
  })

  it('never enlarges a small picture', () => {
    expect(fittedBackgroundSize({ width: 800, height: 600 }, { width: 1920, height: 1080 }, 1)).toEqual({
      width: 800,
      height: 600,
    })
  })

  it('shrinks a large picture to show all of it, keeping its shape', () => {
    // A portrait phone photo in a landscape window: limited by height, nothing cropped.
    const size = fittedBackgroundSize({ width: 3024, height: 4032 }, { width: 1536, height: 730 }, 1.25)
    expect(size.height).toBeCloseTo(730)
    expect(size.width / size.height).toBeCloseTo(3024 / 4032)
  })
})

describe('pictureRect', () => {
  it('centres a covering picture, cropping the longer side', () => {
    expect(pictureRect({ width: 1000, height: 1000 }, { width: 1600, height: 900 }, 'fill', 1)).toEqual({
      x: 0,
      y: -350,
      width: 1600,
      height: 1600,
    })
  })

  it('centres a fitted picture, leaving the page around it', () => {
    expect(pictureRect({ width: 800, height: 600 }, { width: 1600, height: 900 }, 'fit', 1)).toEqual({
      x: 400,
      y: 150,
      width: 800,
      height: 600,
    })
  })
})
