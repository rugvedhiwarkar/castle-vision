/**
 * Sorting real-game moments for the course Middlegame: Foundation
 * (docs/plans/middlegame-course.md, "Inside a chapter"): a moment is a position from a game between
 * two 800–1400 players where one move clearly stood out and the player chose another. Pure
 * functions over the engine's scores and the idea tags of the best move.
 */

export const COURSE_PARTS = ['think', 'tactics', 'plans', 'attack', 'defence'] as const
export type CoursePart = (typeof COURSE_PARTS)[number]

/** How far the best move must stand above the second best: it is then the single right move. */
export const STAND_OUT_CP = 150
/** The most the side to move may already be ahead: a won position teaches little. */
export const MAX_SECOND_CP = 300
/** The least the best move must give to count as a chance missed. */
export const MIN_CHANCE_CP = 100
/** The most the side to move may be behind after the best move, for a defensive moment. */
export const MIN_HOLD_CP = -150
/** A score at or beyond this is a forced mate. */
export const MATE_FROM = 9_000

export interface MomentScores {
  /** The best and second best moves' scores, from the mover's side. */
  best: number
  second: number
  /** Whether the player chose the best move. */
  playedBest: boolean
}

/** Whether a position qualifies: one move stood out and the player missed it. */
export const isMoment = ({ best, second, playedBest }: MomentScores): boolean =>
  !playedBest && best - second >= STAND_OUT_CP && second <= MAX_SECOND_CP && best >= MIN_HOLD_CP

const has = (tags: ReadonlySet<string>, ...wanted: string[]) => wanted.some((tag) => tags.has(tag))

/**
 * The parts of the course a moment serves, from what the best move does. A move can serve several:
 * a knight fork with check is both the scan of Part 1 and a tactic of Part 2.
 */
export function partsOf(tags: ReadonlySet<string>, { best }: Pick<MomentScores, 'best'>): CoursePart[] {
  const parts: CoursePart[] = []
  const chance = best >= MIN_CHANCE_CP
  if (chance && has(tags, 'mate', 'check', 'wins-material')) parts.push('think')
  if (chance && has(tags, 'fork', 'pin', 'skewer', 'discovered')) parts.push('tactics')
  if (chance && has(tags, 'open-file', 'seventh-rank', 'weak-pawn', 'outpost', 'worst-piece'))
    parts.push('plans')
  if (best >= MATE_FROM || (chance && has(tags, 'mate-threat'))) parts.push('attack')
  if (best < MIN_CHANCE_CP + 100 && has(tags, 'removes-threat', 'luft', 'trades-attacker'))
    parts.push('defence')
  return parts
}
