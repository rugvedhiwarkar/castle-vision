import { describe, expect, it } from 'vitest'
import { DEFAULT_PLAY_SETTINGS } from '@/features/play/persistence'
import { levelChanges } from './applyLevel'

describe('levelChanges', () => {
  it('starts a new puzzle player at their level', () => {
    const { glicko } = levelChanges(
      { band: 'improving', rating: 1050 },
      { puzzlesPlayed: 0, play: DEFAULT_PLAY_SETTINGS },
    )
    expect(glicko).toMatchObject({ rating: 1050 })
    expect(glicko?.deviation).toBeLessThan(500)
  })

  it('keeps a puzzle rating the player has earned', () => {
    expect(
      levelChanges({ band: 'club', rating: 1550 }, { puzzlesPlayed: 3, play: DEFAULT_PLAY_SETTINGS }).glicko,
    ).toBeNull()
  })

  it('sets Maia and the player to the level, within what Maia offers, and keeps the other choices', () => {
    const play = { ...DEFAULT_PLAY_SETTINGS, color: 'black' as const, style: 'focused' as const }
    expect(levelChanges({ band: 'improving', rating: 1050 }, { puzzlesPlayed: 0, play }).play).toEqual({
      ...play,
      maiaRating: 1100,
      playerRating: 1050,
    })
    expect(levelChanges({ band: 'new', rating: 400 }, { puzzlesPlayed: 0, play }).play).toMatchObject({
      maiaRating: 600,
      playerRating: 600,
    })
    expect(levelChanges({ band: 'strong', rating: 2900 }, { puzzlesPlayed: 0, play }).play).toMatchObject({
      maiaRating: 2600,
      playerRating: 2600,
    })
  })
})
