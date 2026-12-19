/**
 * The coach's middlegame rules (docs/plans/middlegame-course.md, "Viktor's middlegame rules"): the
 * list that grows chapter by chapter. A rule's id also names its review card. The wording of rules
 * whose chapters are not written yet is a first draft, settled while writing them.
 */

export const RULE_IDS = [
  'scan',
  'candidates',
  'calculate',
  'check-answer',
  'two-targets',
  'pinned-defender',
  'same-line',
  'look-behind',
  'count-defenders',
  'no-squares',
  'before-recapture',
  'worst-piece',
  'outposts',
  'weak-pawns',
  'open-files',
  'plan-routine',
  'count-attackers',
  'sacrifice-pays',
  'last-move',
  'king-air',
  'trade-attacker',
  'never-resign',
] as const

export type RuleId = (typeof RULE_IDS)[number]

export const isRuleId = (value: string): value is RuleId => (RULE_IDS as readonly string[]).includes(value)

export interface MiddlegameRule {
  id: RuleId
  rule: string
}

export const MIDDLEGAME_RULES: readonly MiddlegameRule[] = [
  { id: 'scan', rule: 'Checks, captures, threats: every move, for both sides.' },
  { id: 'candidates', rule: 'Find two candidates before you choose.' },
  { id: 'calculate', rule: 'Calculate until the position is quiet, then count.' },
  { id: 'check-answer', rule: 'Check your answer before you play it.' },
  { id: 'two-targets', rule: 'Look for two targets with one move.' },
  { id: 'pinned-defender', rule: 'A pinned piece is a weak defender: attack it again.' },
  { id: 'same-line', rule: 'Two pieces on one line: look for the skewer or the pin.' },
  { id: 'look-behind', rule: 'When a piece moves, look at what is behind it.' },
  { id: 'count-defenders', rule: 'Count the defenders: take one away and see what falls.' },
  { id: 'no-squares', rule: 'A piece without squares can be trapped.' },
  { id: 'before-recapture', rule: 'Before you recapture, look for a stronger move.' },
  { id: 'worst-piece', rule: 'Improve your worst piece.' },
  { id: 'outposts', rule: 'Knights love outposts.' },
  { id: 'weak-pawns', rule: 'Attack weak pawns; don’t make your own.' },
  { id: 'open-files', rule: 'Rooks belong on open files.' },
  { id: 'plan-routine', rule: 'Weakness, best squares, improve, then break.' },
  { id: 'count-attackers', rule: 'Count attackers and defenders around the king.' },
  { id: 'sacrifice-pays', rule: 'A sacrifice must open the king or win something back.' },
  { id: 'last-move', rule: 'What does their last move want?' },
  { id: 'king-air', rule: 'Give your king air before the back rank bites.' },
  { id: 'trade-attacker', rule: 'Trade the attacker, not the defender.' },
  { id: 'never-resign', rule: 'A lost position is not a lost game: look for checks and stalemate.' },
]

const BY_ID = new Map(MIDDLEGAME_RULES.map((rule) => [rule.id, rule]))

export function middlegameRule(id: RuleId): MiddlegameRule {
  const rule = BY_ID.get(id)
  if (!rule) throw new RangeError(`Unknown middlegame rule ${id}`)
  return rule
}
