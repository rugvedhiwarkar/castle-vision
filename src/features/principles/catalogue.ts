import type { MoveTag } from './rules'

/**
 * Viktor's opening rules (docs/plans/opening-principles-course.md, "Viktor's opening rules"):
 * the list that grows as the player goes through the course, one or two rules per chapter.
 * Each says which move facts follow it and which break it, so an exercise about the rule can
 * tell a principled move from a merely playable one. Opening Principles: Advanced continues the
 * list from rule 15 (docs/plans/opening-principles-advanced-course.md, "Viktor's opening rules,
 * continued"), so the two courses build one list and share one set of review cards.
 */

export const PRINCIPLE_IDS = [
  'centre-pawn',
  'aim-centre',
  'develop',
  'castle',
  'one-move-per-piece',
  'queen-home',
  'few-pawns',
  'f-pawn',
  'connect-rooks',
  'guard-f7',
  'loose',
  'why-free',
  'punish',
  'safe-material',
  'count-tempi',
  'open-when-ahead',
  'closed-when-behind',
  'gambit-pawn',
  'count-grab',
  'attack-centre',
  'pawns-point',
  'fianchetto-pawns',
  'bishop-colour',
  'cramped-trades',
  'bishop-pair',
  'calculate-conflict',
  'opposite-castling',
  'move-order',
  'read-pawns',
  'understand-openings',
] as const

export type PrincipleId = (typeof PRINCIPLE_IDS)[number]

export const isPrincipleId = (value: string): value is PrincipleId =>
  (PRINCIPLE_IDS as readonly string[]).includes(value)

/** The courses that teach the rules; the course decides how strictly its exercises are judged. */
export type PrincipleCourse = 'foundation' | 'advanced'

/**
 * How far below the best move a right answer may fall, per course, in centipawns: about half a
 * pawn for Foundation, a third of a pawn for Advanced (the owner's choices).
 */
export const TOLERANCE_BY_COURSE: Readonly<Record<PrincipleCourse, number>> = { foundation: 50, advanced: 33 }

export interface Principle {
  id: PrincipleId
  /** The rule as the course states it, short enough for a list. */
  rule: string
  /** A short name for buttons and cards. */
  title: string
  course: PrincipleCourse
  /** The course chapter that teaches it (an id of that course's chapters). */
  chapter: string
  /**
   * Moves that follow the rule: any of these groups, every tag of the group present. An empty
   * group means any move that breaks nothing.
   */
  follows: readonly (readonly MoveTag[])[]
  /** Facts that break the rule, whatever else the move does. */
  breaks: readonly MoveTag[]
}

/** The constructive moves that obey a "don't" rule: develop, castle or take the centre. */
const GOOD_OPENING_MOVE: readonly (readonly MoveTag[])[] = [['develops'], ['castles'], ['centre-pawn']]

/** Any move that breaks nothing: the rule is about the whole position, and the engine decides. */
const ANY_SOUND_MOVE: readonly (readonly MoveTag[])[] = [[]]

type Rule = Omit<Principle, 'course'>

/** Rules 1 to 14, taught by Opening Principles: Foundation. */
const FOUNDATION: readonly Rule[] = [
  {
    id: 'centre-pawn',
    rule: 'Put a pawn in the centre.',
    title: 'A pawn in the centre',
    chapter: 'centre',
    follows: [['centre-pawn']],
    breaks: ['leaves-loose'],
  },
  {
    id: 'aim-centre',
    rule: 'Aim your pieces at the centre.',
    title: 'Aim at the centre',
    chapter: 'centre',
    follows: [['towards-centre'], ['centre-pawn']],
    breaks: ['leaves-loose'],
  },
  {
    id: 'develop',
    rule: 'Knights out, then bishops, towards the centre.',
    title: 'Develop',
    chapter: 'develop',
    follows: [['develops', 'towards-centre']],
    breaks: ['leaves-loose'],
  },
  {
    id: 'castle',
    rule: 'Castle early.',
    title: 'Castle',
    chapter: 'castle',
    follows: [['castles']],
    breaks: ['leaves-loose'],
  },
  {
    id: 'one-move-per-piece',
    rule: 'Move each piece once before you move one twice.',
    title: 'One move per piece',
    chapter: 'tempo',
    follows: GOOD_OPENING_MOVE,
    breaks: ['same-piece-twice', 'leaves-loose'],
  },
  {
    id: 'queen-home',
    rule: 'Keep your queen at home until your knights and bishops are out.',
    title: 'The queen stays home',
    chapter: 'queen',
    follows: GOOD_OPENING_MOVE,
    breaks: ['early-queen', 'leaves-loose'],
  },
  {
    id: 'few-pawns',
    rule: 'Move only the pawns you need.',
    title: 'Few pawn moves',
    chapter: 'pawns',
    follows: GOOD_OPENING_MOVE,
    breaks: ['edge-pawn', 'leaves-loose'],
  },
  {
    id: 'f-pawn',
    rule: 'Leave the f-pawn alone.',
    title: 'Leave the f-pawn alone',
    chapter: 'pawns',
    follows: GOOD_OPENING_MOVE,
    breaks: ['f-pawn', 'leaves-loose'],
  },
  {
    id: 'connect-rooks',
    rule: 'Connect your rooks: then the opening is over.',
    title: 'Connect the rooks',
    chapter: 'rooks',
    follows: [['connects-rooks'], ['develops'], ['castles']],
    breaks: ['leaves-loose'],
  },
  {
    id: 'guard-f7',
    rule: 'Guard f7 (or f2).',
    title: 'Guard f7',
    chapter: 'f7',
    follows: [[]],
    breaks: ['leaves-loose'],
  },
  {
    id: 'loose',
    rule: 'Before every move: what is loose, and what does my opponent threaten?',
    title: 'Is anything loose?',
    chapter: 'hanging',
    follows: [[]],
    breaks: ['leaves-loose'],
  },
  {
    id: 'why-free',
    rule: 'When something looks free, ask why.',
    title: 'Ask why it is free',
    chapter: 'traps',
    follows: [[]],
    breaks: ['leaves-loose'],
  },
  {
    id: 'punish',
    rule: 'Punish rule-breakers by developing with tempo.',
    title: 'Punish the rule-breaker',
    chapter: 'punish',
    follows: [['attacks-queen'], ['captures']],
    breaks: ['leaves-loose'],
  },
  {
    id: 'safe-material',
    rule: 'Safe material beats a rule.',
    title: 'Take what is safe',
    chapter: 'bend',
    follows: [['captures']],
    breaks: ['leaves-loose'],
  },
]

/**
 * A rule about the whole position: any sound move may carry it out, and the engine decides. The
 * Advanced rules break on nothing, not even a piece left loose: at this level a move that leaves
 * a piece en prise is often the tactic the position needs, and the third of a pawn says if it is.
 */
const positional = (id: PrincipleId, rule: string, title: string, chapter: string): Rule => ({
  id,
  rule,
  title,
  chapter,
  follows: ANY_SOUND_MOVE,
  breaks: [],
})

/** Rules 15 to 30, taught by Opening Principles: Advanced. */
const ADVANCED: readonly Rule[] = [
  {
    id: 'count-tempi',
    rule: 'Count the tempi: a pawn is worth about three moves.',
    title: 'Count the tempi',
    chapter: 'tempi',
    follows: [...GOOD_OPENING_MOVE, ['captures']],
    breaks: [],
  },
  {
    id: 'open-when-ahead',
    rule: 'Ahead in development? Open the position.',
    title: 'Open it when ahead',
    chapter: 'lead',
    follows: [['pawn-break'], ['captures']],
    breaks: [],
  },
  positional(
    'closed-when-behind',
    'Behind in development? Keep it closed.',
    'Keep it closed when behind',
    'lead',
  ),
  positional('gambit-pawn', 'Take a gambit pawn only if you can finish developing.', 'Gambits', 'gambits'),
  positional(
    'count-grab',
    'Before you grab a pawn, count the moves it costs.',
    'Count before you grab',
    'pawn-grabs',
  ),
  {
    id: 'attack-centre',
    rule: 'You may control the centre from afar, but you must attack it later.',
    title: 'Attack the centre',
    chapter: 'pawn-centres',
    follows: [['pawn-break'], ['centre-pawn'], ['towards-centre']],
    breaks: [],
  },
  {
    id: 'pawns-point',
    rule: 'When the centre is closed, play where your pawns point.',
    title: 'Play where the pawns point',
    chapter: 'centre-types',
    follows: [['pawn-break']],
    breaks: [],
  },
  positional(
    'fianchetto-pawns',
    'Keep the pawns in front of a fianchettoed bishop.',
    'The fianchetto',
    'fianchetto',
  ),
  positional(
    'bishop-colour',
    'Put your pawns on the other colour from your bishop.',
    'Good and bad bishops',
    'bishops-outposts',
  ),
  {
    id: 'cramped-trades',
    rule: 'The cramped side wants trades.',
    title: 'Trade when cramped',
    chapter: 'trades',
    follows: [['captures']],
    breaks: [],
  },
  positional('bishop-pair', 'In an open position, keep the bishop pair.', 'The bishop pair', 'trades'),
  positional('calculate-conflict', 'When two rules argue, calculate.', 'When rules argue', 'conflicts'),
  positional(
    'opposite-castling',
    'Castle on opposite sides only if your attack is faster.',
    'Where to castle',
    'castling',
  ),
  positional(
    'move-order',
    'Choose the move order that leaves your opponent the fewest good set-ups.',
    'Move orders',
    'move-orders',
  ),
  positional('read-pawns', 'Read the pawns: they tell you the plan.', 'Read the pawns', 'structure'),
  positional(
    'understand-openings',
    'Play openings whose plans you understand.',
    'Your repertoire',
    'repertoire',
  ),
]

/** A course's rules, marked with the course that teaches them. */
const taughtBy = (course: PrincipleCourse, rules: readonly Rule[]): Principle[] =>
  rules.map((rule) => Object.assign({ course }, rule))

export const PRINCIPLES: readonly Principle[] = [
  ...taughtBy('foundation', FOUNDATION),
  ...taughtBy('advanced', ADVANCED),
]

const BY_ID = new Map(PRINCIPLES.map((principle) => [principle.id, principle]))

/** The rule's place in the one list the two courses build, from 1. */
export const ruleNumber = (id: PrincipleId): number => PRINCIPLE_IDS.indexOf(id) + 1

/** How strictly an exercise about `principle` is judged, in centipawns. */
export const toleranceOf = (principle: Pick<Principle, 'course'>): number =>
  TOLERANCE_BY_COURSE[principle.course]

export function principleById(id: PrincipleId): Principle {
  const principle = BY_ID.get(id)
  if (!principle) throw new RangeError(`Unknown principle ${id}`)
  return principle
}

/** Whether a move with `tags` follows `principle`. */
export const follows = (principle: Principle, tags: ReadonlySet<MoveTag>): boolean =>
  principle.follows.some((group) => group.every((tag) => tags.has(tag))) &&
  !principle.breaks.some((tag) => tags.has(tag))

/** The rules a move with `tags` breaks, among `principles`. */
export const brokenBy = (principles: readonly Principle[], tags: ReadonlySet<MoveTag>): Principle[] =>
  principles.filter((principle) => principle.breaks.some((tag) => tags.has(tag)))
