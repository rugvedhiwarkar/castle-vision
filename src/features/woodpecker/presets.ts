export interface LevelPreset {
  id: string
  label: string
  range: readonly [min: number, max: number]
  description: string
  /**
   * The level from which the preset is suggested. Woodpecker sets are solved again and
   * again, so a set sits mostly below the player.
   */
  suggestedFrom: number
}

export const LEVEL_PRESETS: readonly LevelPreset[] = [
  {
    id: 'foundation',
    label: 'Foundation',
    range: [600, 1000],
    description: 'Core motifs: forks, pins, mate in 1–2',
    suggestedFrom: 0,
  },
  {
    id: 'developing',
    label: 'Developing',
    range: [800, 1300],
    description: 'Recommended below 1500',
    suggestedFrom: 900,
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    range: [1100, 1600],
    description: 'Two- and three-move combinations',
    suggestedFrom: 1500,
  },
  {
    id: 'advanced',
    label: 'Advanced',
    range: [1400, 2000],
    description: 'Deeper calculation and quiet moves',
    suggestedFrom: 1900,
  },
]

export const DEFAULT_PRESET_ID = 'developing'

/** The preset for a player at `rating`, or the default when the level is unknown. */
export function presetForRating(rating: number | null): LevelPreset {
  const preset =
    rating === null
      ? LEVEL_PRESETS.find((candidate) => candidate.id === DEFAULT_PRESET_ID)
      : LEVEL_PRESETS.findLast((candidate) => candidate.suggestedFrom <= rating)
  if (!preset) throw new RangeError('No Woodpecker presets')
  return preset
}

/** Bounds for a custom rating range (the puzzle pool spans 400–2599). */
export const CUSTOM_RANGE = { min: 400, max: 2600, step: 50 } as const

export const SET_SIZES = [50, 100, 200, 300, 500] as const
export type SetSize = (typeof SET_SIZES)[number]
export const DEFAULT_SET_SIZE: SetSize = 300
