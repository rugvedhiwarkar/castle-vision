import { ChessBishop, ChessKnight, ChessPawn, ChessQueen, ChessRook, type LucideIcon } from 'lucide-react'

/**
 * A player's level: the band they recognise themselves in, and one rating-like number on
 * the scale of Lichess puzzle ratings that the rest of the app tunes itself by.
 */

export const LEVEL_BAND_IDS = ['new', 'beginner', 'improving', 'club', 'strong'] as const
export type LevelBandId = (typeof LEVEL_BAND_IDS)[number]

export interface LevelBand {
  id: LevelBandId
  label: string
  /** One word, for the five side by side. */
  shortLabel: string
  description: string
  /** The pieces climb in value with the band. */
  icon: LucideIcon
  /** Ratings the band covers, for those who know theirs; the top band has no upper end. */
  range: readonly [min: number, max: number | null]
  /** The number used when the band is chosen without a rating. */
  rating: number
}

/** Where a rating came from; a band chosen without a number has none. */
export const LEVEL_SOURCES = ['typed', 'lichess', 'chesscom', 'puzzles'] as const
export type LevelSource = (typeof LEVEL_SOURCES)[number]

export interface Level {
  band: LevelBandId
  rating: number
  /**
   * Kept because ratings from different places are not the same scale: a Chess.com 1000 is
   * not a Lichess 1000. The number is used as it is; the source says what it means.
   */
  source?: LevelSource
}

/** The lowest and highest numbers a level can hold: room for the strongest online ratings. */
export const LEVEL_RATING = { min: 400, max: 3500 } as const

export const LEVEL_BANDS: readonly LevelBand[] = [
  {
    id: 'new',
    label: 'New to chess',
    shortLabel: 'New',
    description: 'Learning how the pieces move',
    icon: ChessPawn,
    range: [LEVEL_RATING.min, LEVEL_RATING.min],
    rating: LEVEL_RATING.min,
  },
  {
    id: 'beginner',
    label: 'Beginner',
    shortLabel: 'Beginner',
    description: 'You know the rules',
    icon: ChessKnight,
    range: [400, 800],
    rating: 600,
  },
  {
    id: 'improving',
    label: 'Improving',
    shortLabel: 'Improving',
    description: 'You play regularly and want to get better',
    icon: ChessBishop,
    range: [800, 1300],
    rating: 1050,
  },
  {
    id: 'club',
    label: 'Club player',
    shortLabel: 'Club',
    description: 'You know the basics of every phase',
    icon: ChessRook,
    range: [1300, 1800],
    rating: 1550,
  },
  {
    id: 'strong',
    label: 'Strong',
    shortLabel: 'Strong',
    description: 'You calculate well and know your openings',
    icon: ChessQueen,
    range: [1800, null],
    rating: 2000,
  },
]

export function levelBand(id: LevelBandId): LevelBand {
  const band = LEVEL_BANDS.find((candidate) => candidate.id === id)
  if (!band) throw new RangeError(`Unknown level band: ${id}`)
  return band
}

/** "about 800–1300", "about 1800+", or nothing for a band without ratings. */
export function bandRatingText({ range: [min, max] }: LevelBand): string {
  if (max === min) return ''
  return max === null ? `about ${min}+` : `about ${min}–${max}`
}

export const clampLevelRating = (rating: number): number =>
  Math.round(Math.min(LEVEL_RATING.max, Math.max(LEVEL_RATING.min, rating)))

/**
 * The band a known rating falls in. Someone with a rating has played rated games, so a
 * rating never places them in "New to chess", however low it is.
 */
export function bandForRating(rating: number): LevelBand {
  return LEVEL_BANDS.findLast((band) => band.id !== 'new' && band.range[0] <= rating) ?? levelBand('beginner')
}

export const levelFromBand = (id: LevelBandId): Level => ({ band: id, rating: levelBand(id).rating })

export function levelFromRating(rating: number, source?: LevelSource): Level {
  const clamped = clampLevelRating(rating)
  return { band: bandForRating(clamped).id, rating: clamped, ...(source && { source }) }
}

const SOURCE_TEXT: Readonly<Record<LevelSource, (rating: number) => string>> = {
  typed: (rating) => `${rating}, as you entered it`,
  lichess: (rating) => `${rating} on Lichess`,
  chesscom: (rating) => `${rating} on Chess.com`,
  puzzles: (rating) => `${rating} from the level puzzles`,
}

/** "1612 on Lichess", or nothing for a band chosen without a number. */
export const levelSourceText = ({ rating, source }: Level): string =>
  source ? SOURCE_TEXT[source](rating) : ''
