import { pick, type Rng } from '@/lib/random'
import { TOLERANCE_CP } from './judge'
import type { PrincipleId } from './catalogue'
import type { MoveFacts, MoveTag } from './rules'

/**
 * The rules of an opening play-out (docs/plans/opening-principles-course.md, "Play-out mode"):
 * the first twelve moves against Maia at the player's level. Viktor stops the game when a move
 * breaks a rule in force and the engine agrees it costs something, or when it is a blunder; the
 * player then retries from before the move. In rule-breaker mode the opponent now and then picks
 * a human-looking move that breaks a rule and can be punished. Everything here decides from
 * facts and engine scores; the hook around it does the waiting.
 */

/** The player's moves in a play-out. */
export const PLAYOUT_MOVES = 12
/** A move that loses more than this (centipawns) is stopped as a blunder, rule or no rule. */
export const BLUNDER_CP = 150
/**
 * The stop of a play-out from a named opening (Opening Principles: Advanced), stricter for
 * 1200–1800 players: a move that gives away a pawn's worth of what the opening gave.
 */
export const OPENING_START_STOP_CP = 100
/** A centre pawn is expected within the player's first moves. */
const CENTRE_PAWN_BY_MOVE = 4

const CONSTRUCTIVE: readonly MoveTag[] = ['develops', 'centre-pawn', 'castles', 'captures']

export interface MoveContext {
  facts: MoveFacts
  /** The player's moves so far, this one included. */
  moveNumber: number
  /** Whether the player was in check before the move (a forced reply breaks nothing). */
  wasInCheck: boolean
  /** Whether the player has a pawn on one of the four centre squares after the move. */
  centrePawnAfter: boolean
}

/** A move that brings nothing: no development, centre pawn, castling or capture. */
const isNothingMove = (facts: MoveFacts): boolean => !CONSTRUCTIVE.some((tag) => facts.tags.has(tag))

/** How a move breaks each rule in a play-out. Rules that only a position can judge break never. */
const FAULTS: Readonly<Record<PrincipleId, (context: MoveContext) => boolean>> = {
  'centre-pawn': ({ facts, moveNumber, centrePawnAfter }) =>
    moveNumber <= CENTRE_PAWN_BY_MOVE && !centrePawnAfter && isNothingMove(facts),
  'aim-centre': ({ facts }) => facts.tags.has('develops') && !facts.tags.has('towards-centre'),
  develop: ({ facts }) => facts.tags.has('develops') && !facts.tags.has('towards-centre'),
  castle: ({ facts }) => facts.tags.has('king-walk'),
  'one-move-per-piece': ({ facts }) => facts.tags.has('same-piece-twice'),
  'queen-home': ({ facts }) => facts.tags.has('early-queen'),
  'few-pawns': ({ facts }) => facts.tags.has('edge-pawn'),
  'f-pawn': ({ facts }) => facts.tags.has('f-pawn'),
  'connect-rooks': () => false,
  'guard-f7': () => false,
  loose: ({ facts }) => facts.tags.has('leaves-loose'),
  'why-free': ({ facts }) => facts.tags.has('leaves-loose'),
  punish: () => false,
  'safe-material': () => false,
  // Rules about the whole position: only the engine can say when they are broken.
  'count-tempi': () => false,
  'open-when-ahead': () => false,
  'closed-when-behind': () => false,
  'gambit-pawn': () => false,
  'count-grab': () => false,
  'attack-centre': () => false,
  'pawns-point': () => false,
  'fianchetto-pawns': () => false,
  'bishop-colour': () => false,
  'cramped-trades': () => false,
  'bishop-pair': () => false,
  'calculate-conflict': () => false,
  'opposite-castling': () => false,
  'move-order': () => false,
  'read-pawns': () => false,
  'understand-openings': () => false,
}

/** The rules in force that the move breaks, in the order given. */
export const faultsOf = (rules: readonly PrincipleId[], context: MoveContext): PrincipleId[] =>
  context.wasInCheck ? [] : rules.filter((rule) => FAULTS[rule](context))

export type BoutVerdict =
  | { kind: 'fine' }
  /** Broke `principle`, but the engine finds the move fine: a word, no stop. */
  | { kind: 'note'; principle: PrincipleId }
  | { kind: 'stop-rule'; principle: PrincipleId; loss: number }
  | { kind: 'stop-blunder'; loss: number }

/**
 * Judges a player's move from the rules it breaks and what it lost against the best move; a
 * move losing more than `stopCp` is stopped whatever rules it keeps.
 */
export function judgeBoutMove(
  faults: readonly PrincipleId[],
  loss: number,
  stopCp = BLUNDER_CP,
): BoutVerdict {
  const [fault] = faults
  if (fault && loss > TOLERANCE_CP) return { kind: 'stop-rule', principle: fault, loss }
  if (loss > stopCp) return { kind: 'stop-blunder', loss }
  return fault ? { kind: 'note', principle: fault } : { kind: 'fine' }
}

export const isStop = (verdict: BoutVerdict): boolean =>
  verdict.kind === 'stop-rule' || verdict.kind === 'stop-blunder'

export type BoutGrade = 'missed' | 'solved' | 'clean'

/** Clean without a stop, Solved after retries, Missed when the player gave up. */
export const boutGrade = (stops: number, gaveUp: boolean): BoutGrade =>
  gaveUp ? 'missed' : stops === 0 ? 'clean' : 'solved'

// Rule-breaker mode

/** Chance, per opponent move, of looking for a rule-breaking move. */
export const RULE_BREAK_CHANCE = 0.35
/** Rule breaks per play-out at most, so the game stays a game. */
export const MAX_RULE_BREAKS = 2
/** A move counts as human-looking when Maia gives it at least this probability. */
export const HUMAN_FLOOR = 0.03
/** How many of the likeliest rule-breaking moves are checked with the engine. */
export const BREAK_CANDIDATES = 3
/** A rule break is chosen only when the player's best answer gains this much over Maia's own move. */
export const PUNISH_GAIN_CP = 80

/** The facts that make an opponent's move a rule break worth punishing. */
const BREAK_TAGS: readonly MoveTag[] = ['early-queen', 'edge-pawn', 'f-pawn', 'same-piece-twice', 'king-walk']

/** Whether an opponent's move breaks a rule: an early queen, a needless pawn move, or a pawn grab. */
export const breaksARule = (facts: MoveFacts): boolean =>
  BREAK_TAGS.some((tag) => facts.tags.has(tag)) || facts.captured === 1

export interface MaiaCandidate {
  uci: string
  probability: number
  facts: MoveFacts
}

/** Whether to look for a rule break on this move. */
export const wantsRuleBreak = (breaksSoFar: number, rng: Rng): boolean =>
  breaksSoFar < MAX_RULE_BREAKS && rng() < RULE_BREAK_CHANCE

/** The human-looking rule-breaking moves worth checking, likeliest first. */
export const breakCandidates = (moves: readonly MaiaCandidate[]): MaiaCandidate[] =>
  moves
    .filter((move) => move.probability >= HUMAN_FLOOR && breaksARule(move.facts))
    .toSorted((a, b) => b.probability - a.probability)
    .slice(0, BREAK_CANDIDATES)

/**
 * The rule break to play: among the checked candidates (`gain`: what the player's best answer
 * wins over the reply to Maia's own move, in centipawns), one that can really be punished.
 */
export function chooseRuleBreak(checked: readonly { uci: string; gain: number }[], rng: Rng): string | null {
  const punishable = checked.filter(({ gain }) => gain >= PUNISH_GAIN_CP)
  return punishable.length > 0 ? pick(punishable, rng).uci : null
}
