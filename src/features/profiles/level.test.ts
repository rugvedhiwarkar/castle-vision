import { describe, expect, it } from 'vitest'
import {
  bandForRating,
  bandRatingText,
  LEVEL_BANDS,
  LEVEL_RATING,
  levelBand,
  levelFromBand,
  levelFromRating,
} from './level'

describe('level bands', () => {
  it('climb without gaps, each typical rating inside its own band', () => {
    const rated = LEVEL_BANDS.filter((band) => band.id !== 'new')
    expect(rated.map((band) => band.range[0])).toEqual([
      LEVEL_RATING.min,
      ...rated.slice(0, -1).map((band) => band.range[1]),
    ])
    for (const band of LEVEL_BANDS) {
      const [min, max] = band.range
      expect(band.rating).toBeGreaterThanOrEqual(min)
      expect(band.rating).toBeLessThanOrEqual(max ?? LEVEL_RATING.max)
    }
  })

  it('show their ratings in words', () => {
    expect(bandRatingText(levelBand('new'))).toBe('')
    expect(bandRatingText(levelBand('improving'))).toBe('about 800–1300')
    expect(bandRatingText(levelBand('strong'))).toBe('about 1800+')
  })
})

describe('bandForRating', () => {
  it('finds the band a rating falls in, the lower band taking its upper edge', () => {
    expect(bandForRating(650).id).toBe('beginner')
    expect(bandForRating(800).id).toBe('improving')
    expect(bandForRating(1799).id).toBe('club')
    expect(bandForRating(2400).id).toBe('strong')
  })

  it('never calls a rated player new to chess', () => {
    expect(bandForRating(100).id).toBe('beginner')
    expect(bandForRating(LEVEL_RATING.min).id).toBe('beginner')
  })
})

describe('levels', () => {
  it('come from a band with its typical rating', () => {
    expect(levelFromBand('club')).toEqual({ band: 'club', rating: 1550 })
  })

  it('come from a rating, kept within range and whole', () => {
    expect(levelFromRating(1234.6)).toEqual({ band: 'improving', rating: 1235 })
    expect(levelFromRating(50)).toEqual({ band: 'beginner', rating: LEVEL_RATING.min })
    expect(levelFromRating(5000)).toEqual({ band: 'strong', rating: LEVEL_RATING.max })
  })
})
