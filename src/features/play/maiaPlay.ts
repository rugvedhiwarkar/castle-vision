import type { MoveProbability } from './engine'
import type { Rng } from '@/lib/random'

/** How Maia turns its move probabilities into a move. */
export const MAIA_STYLE_IDS = ['human', 'focused', 'gentle'] as const
export type MaiaStyle = (typeof MAIA_STYLE_IDS)[number]

export const MAIA_STYLES: readonly { value: MaiaStyle; label: string; description: string }[] = [
  {
    value: 'human',
    label: 'Human-like',
    description: 'Varies its play like a real opponent, picking among the moves people at its level choose.',
  },
  {
    value: 'focused',
    label: 'Most likely',
    description: 'Always plays the single most typical move for its rating. Steadier and a little stronger.',
  },
  {
    value: 'gentle',
    label: 'Gentle',
    description:
      'For your first games: often picks a weaker move that people at its level also play, so you can win some.',
  },
]

export const MAIA_RATING = { min: 600, max: 2600, step: 100 } as const
export const PLAYER_RATING = { min: 600, max: 2600, step: 50 } as const

const toStep = (rating: number, { min, max, step }: { min: number; max: number; step: number }): number =>
  Math.min(max, Math.max(min, Math.round(rating / step) * step))

/** Maia at the player's own level, as near as its steps allow. */
export const playRatingsFor = (rating: number): { maiaRating: number; playerRating: number } => ({
  maiaRating: toStep(rating, MAIA_RATING),
  playerRating: toStep(rating, PLAYER_RATING),
})

/**
 * When varying its play, Maia only considers moves at least this fraction as likely as
 * its favourite. Sampling the raw distribution would occasionally pick moves almost no
 * human plays; the floor keeps the variety without those outliers.
 */
const RELATIVE_FLOOR = 0.1

/**
 * The gentle opponent (docs/plans/beginner-course.md, "A gentle first opponent") looks further down
 * Maia's list, and flattens the odds: a move a quarter as likely as the favourite is picked half as
 * often. Every move it plays is still one that people at Maia's level play; it simply chooses the
 * weaker ones more often, which at 600 means pieces left loose and chances missed.
 */
const GENTLE_FLOOR = 0.02
const GENTLE_POWER = 0.5

/** Picks Maia's move from its probabilities (most likely first). */
export function chooseMove(moves: readonly MoveProbability[], style: MaiaStyle, rng: Rng): string {
  const [best] = moves
  if (!best) throw new RangeError('chooseMove() needs at least one legal move')
  if (style === 'focused') return best.uci

  const gentle = style === 'gentle'
  const floor = gentle ? GENTLE_FLOOR : RELATIVE_FLOOR
  const weight = (probability: number): number => (gentle ? probability ** GENTLE_POWER : probability)
  const candidates = moves.filter((move) => move.probability >= best.probability * floor)
  const total = candidates.reduce((sum, move) => sum + weight(move.probability), 0)
  let threshold = rng() * total
  for (const move of candidates) {
    threshold -= weight(move.probability)
    if (threshold < 0) return move.uci
  }
  return best.uci
}

/** Draw offers are declined in the opening, where nothing has been played for yet. */
export const MIN_DRAW_PLY = 20
/** Maia takes a draw only when it expects to score less than this by playing on. */
const DRAW_ACCEPT_BELOW = 0.45

/** Whether Maia accepts a draw, given its own predicted score in the current position. */
export const acceptsDraw = (maiaExpectedScore: number, ply: number): boolean =>
  ply >= MIN_DRAW_PLY && maiaExpectedScore < DRAW_ACCEPT_BELOW

/**
 * A short, human-feeling pause before Maia moves: brisk in the opening, more
 * deliberate later. Inference itself takes ~0.1 s, so this is almost all of the wait.
 */
export function thinkingDelayMs(ply: number, rng: Rng): number {
  const base = ply < 12 ? 350 : 650
  return base + Math.round(rng() * 650)
}
