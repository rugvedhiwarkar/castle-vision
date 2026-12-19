import type { Classification } from '@/features/games/classification'
import type { Outcome } from '../game'
import type { LiveMoveFact } from './liveFacts'

/**
 * The coach's remarks during a game, written by rule from {@link LiveMoveFact}s. He is
 * the opponent as well as the coach, so he speaks in the first person about his own moves,
 * and never names the move that would punish his own slip: finding it is the lesson.
 */

const quoted = (line: readonly string[]) => (line.length > 1 ? ` (${line.join(' ')})` : '')

/** Short nods for sound moves, varied by ply so they do not repeat move after move. */
const NODS = ['Good.', 'Sensible.', 'That is the right idea.', 'Well played.', 'Solid.', 'Just so.']

/** Sound moves get a nod only every few moves; constant praise means nothing. */
const NOD_EVERY = 3

const nod = (ply: number) => NODS[Math.floor(ply / 2) % NODS.length] ?? NODS[0]

function yourMove(fact: LiveMoveFact): string | null {
  const move = `${fact.moveNumber} ${fact.played}`
  const better = fact.better ? `${fact.better} was the move${quoted(fact.line)}` : null
  switch (fact.mark) {
    case 'brilliant':
      return `${move}!! Brilliant. You give up material, and it is exactly what Stockfish would play.`
    case 'great':
      return `${move}! A great move, the only good one in the position.`
    case 'blunder':
      return `${move}?? I am afraid that is a blunder: ${fact.swing}. ${better ?? 'Stop and look at my replies'}.`
    case 'mistake':
      return `${move}? A mistake (${fact.swing}). ${better ?? 'There was something better'}.`
    case 'miss':
      return `${move} lets me off the hook. My last move was an error, and ${fact.better ?? 'the best move'} would have made me pay${quoted(fact.line)}.`
    case 'inaccuracy':
      return `${move} is a little imprecise.${fact.better ? ` ${fact.better} was more accurate.` : ''}`
    case 'good':
      return fact.better ? `${move} is playable, though ${fact.better} was stronger.` : null
    case 'forced':
      return null
    default:
      return fact.ply % (2 * NOD_EVERY) < 2 ? `${move}. ${nod(fact.ply)}` : null
  }
}

const MY_SLIPS: ReadonlySet<Classification> = new Set(['blunder', 'mistake', 'miss'])

function myMove(fact: LiveMoveFact): string | null {
  const move = `${fact.moveNumber} ${fact.played}`
  if (MY_SLIPS.has(fact.mark)) {
    return `${move}… oh dear, that was a slip of mine (${fact.swing} for you). Can you find how to punish it?`
  }
  if (fact.mark === 'brilliant' || fact.mark === 'great')
    return `${move}! I am rather pleased with that one. Look carefully at what it threatens.`
  return null
}

/** The rule-written remark on a move, or null when the move needs no comment. */
export const liveRemark = (fact: LiveMoveFact): string | null =>
  fact.side === 'you' ? yourMove(fact) : myMove(fact)

/** Remarks worth having Claude reword: the moments a player remembers. */
const KEY_MARKS: Readonly<Record<LiveMoveFact['side'], ReadonlySet<Classification>>> = {
  you: new Set(['brilliant', 'great', 'blunder', 'mistake', 'miss']),
  coach: MY_SLIPS,
}

export const isKeyMoment = (fact: LiveMoveFact): boolean => KEY_MARKS[fact.side].has(fact.mark)

/** The coach's word when the game ends. */
export function endingRemark(outcome: Outcome, playerColor: Outcome['winner']): string {
  if (outcome.winner === null) {
    return outcome.termination === 'draw-agreement'
      ? 'A draw it is. Thank you for the game.'
      : 'A draw. Thank you for the game; have a look at the review to see where it could have gone either way.'
  }
  // Only the player can resign, so a win for them is always on the board.
  if (outcome.winner === playerColor) return 'Checkmate. Very well played: you saw it through to the end.'
  return outcome.termination === 'checkmate'
    ? 'Checkmate. Do not be discouraged: go through the game once more and the lesson will stick.'
    : 'You resigned. Analyse the game afterwards and find the moment it turned.'
}
