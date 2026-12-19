import type { LineEnd, MoveRule } from './build'

/** Plain-language names for why a move is in a tree and why a line stops. */

export const RULE_LABELS: Readonly<Record<MoveRule, string>> = {
  start: 'Plan',
  fixed: 'Plan',
  engine: 'Engine’s best',
  practical: 'Practical choice',
  decisive: 'Safe win',
  covered: 'Common reply',
  punish: 'Rare mistake',
}

export const RULE_DESCRIPTIONS: Readonly<Record<MoveRule, string>> = {
  start: 'Fixed by the course plan.',
  fixed: 'Fixed by the course plan.',
  engine: 'Stockfish’s best move.',
  practical: 'Nearly as good as the engine’s move, and it scores clearly better in players’ games.',
  decisive: 'Keeps a winning advantage the simple way, rather than the engine’s sharpest win.',
  covered: 'Played often enough at this level to prepare for.',
  punish: 'Rarely played, but bad enough that you should know how to punish it.',
}

export const END_LABELS: Readonly<Record<LineEnd, string>> = {
  depth: 'The line has reached its full length.',
  'few-games': 'Too few games from here for the statistics to guide the next move.',
  'no-replies': 'No reply here is played often enough to prepare.',
  transposition: 'This position is reached by another line of the tree, which continues from it.',
  punished: 'The mistake has been punished: you are clearly better.',
  'game-over': 'The game is over.',
  'no-engine-move': 'No engine evaluation was available here.',
}
