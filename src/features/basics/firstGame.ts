import { MAIA_RATING, PLAYER_RATING } from '@/features/play/maiaPlay'
import type { PlaySettings } from '@/features/play/persistence'

/**
 * The game that ends First Moves: the player takes White against the coach, who plays the gentle
 * opponent's moves at Maia's lowest level and comments as he goes. The player's own Play settings
 * are left as they were.
 */
export const firstGameSettings = (settings: PlaySettings): PlaySettings => ({
  ...settings,
  opponent: 'coach',
  maiaRating: MAIA_RATING.min,
  playerRating: PLAYER_RATING.min,
  style: 'gentle',
  color: 'white',
})
