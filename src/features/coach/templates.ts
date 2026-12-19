import type { Classification } from '@/features/games/classification'
import type { GameFacts, MomentFact, WeekFacts } from './facts'
import type { Walkthrough } from './walkthrough'

/**
 * Plain commentary written from the facts by rule, used when no AI is set up (or when the
 * AI's text fails the move check). Short, accurate, and in the coach's calm voice.
 */

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

const RESULT_TEXT = {
  win: 'You won',
  draw: 'You drew',
  loss: 'You lost',
  unfinished: 'The game was not finished',
} as const

const count = (marks: GameFacts['marks']['you'], mark: Classification) => marks[mark] ?? 0

/** "1 brilliant move and 2 great moves", from the marks that apply. */
function listMarks(
  marks: GameFacts['marks']['you'],
  wanted: readonly (readonly [Classification, string])[],
): string {
  const parts = wanted
    .filter(([mark]) => count(marks, mark) > 0)
    .map(([mark, noun]) => plural(count(marks, mark), noun))
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

const GOOD_MARKS = [
  ['brilliant', 'brilliant move'],
  ['great', 'great move'],
] as const
const BAD_MARKS = [
  ['blunder', 'blunder'],
  ['mistake', 'mistake'],
  ['miss', 'missed chance'],
] as const

function intro(facts: GameFacts): string {
  const { you, opponent } = facts
  const opening = facts.opening ? ` from the ${facts.opening}` : ''
  const parts = [
    `${RESULT_TEXT[facts.result]} this ${facts.speed.toLowerCase()} game against ${opponent.name}${opening}.`,
  ]
  if (you.accuracy !== null) {
    parts.push(
      `Your accuracy was ${you.accuracy}%${opponent.accuracy === null ? '' : `, against ${opponent.accuracy}% for your opponent`}.`,
    )
  }
  const good = listMarks(facts.marks.you, GOOD_MARKS)
  const bad = listMarks(facts.marks.you, BAD_MARKS)
  if (good && bad) parts.push(`You played ${good}, and made ${bad}.`)
  else if (good) parts.push(`You played ${good}, and Stockfish found no mistakes of yours.`)
  else if (bad) parts.push(`Stockfish counts ${bad} of yours.`)
  else parts.push('Stockfish found no mistakes or blunders of yours.')
  if (facts.moments.length > 0) parts.push('Let us walk through the moments that mattered.')
  return parts.join(' ')
}

const quoted = (line: readonly string[]) => (line.length > 1 ? ` (${line.join(' ')})` : '')

function momentText(moment: MomentFact): string {
  const move = `${moment.moveNumber} ${moment.played}`
  const clock =
    moment.side === 'you' && moment.clockSeconds !== null && moment.clockSeconds < 60
      ? ` with ${moment.clockSeconds} seconds left`
      : ''
  const better = moment.better ? `${moment.better} was better${quoted(moment.engineLine)}.` : ''
  if (moment.side === 'opponent') {
    const punish = moment.punish
    const reply = !punish
      ? ''
      : punish.found
        ? ` You punished it with ${punish.move}${quoted(punish.line)}.`
        : ` ${punish.move} would have punished it${quoted(punish.line)}.`
    switch (moment.mark) {
      case 'brilliant':
        return `${move}!! A brilliant sacrifice by your opponent, and Stockfish’s first choice.`
      case 'miss':
        return `${move}: your opponent missed the chance to punish you (${moment.swing} for you).`
      default:
        return `${move} was a ${moment.mark} by your opponent (${moment.swing} for you).${reply}`
    }
  }
  switch (moment.mark) {
    case 'brilliant':
      return `${move}!! Brilliant: you gave up material, and Stockfish rates it the best move${moment.engineLine.length > 1 ? `. The idea runs ${moment.engineLine.join(' ')}` : ''}.`
    case 'great': {
      const next = moment.nextBest
        ? ` The next best, ${moment.nextBest.move}, would have left you at ${moment.nextBest.score}.`
        : ''
      return `${move}! A great move: the only good one in the position.${next}`
    }
    case 'miss':
      return `${move} missed your chance. Your opponent had just gone wrong, and ${moment.better ?? 'the best move'} would have made them pay${quoted(moment.engineLine)}. Instead the evaluation went from ${moment.swing}.`
    default:
      return `${move} was a ${moment.mark}${clock}: the evaluation went from ${moment.swing}. ${better}`.trim()
  }
}

function closing(facts: GameFacts): string {
  const errors = facts.moments.filter(
    (moment) => moment.side === 'you' && ['blunder', 'mistake', 'miss'].includes(moment.mark),
  )
  if (errors.length === 0) return 'A clean game from you. Keep playing like that.'
  const phases = new Set(errors.map((moment) => moment.phase))
  const phase = [...phases][0]
  if (phases.size === 1 && phase) {
    return errors.length === 1
      ? `Your costly moment came in the ${phase}. ${PHASE_ADVICE[phase]}`
      : `All of your costly moments came in the ${phase}, so that is the part of the game to look at first. ${PHASE_ADVICE[phase]}`
  }
  return 'Take one habit into your next game: before each move, look at every check and capture your opponent could answer with.'
}

/** The rule-written walkthrough of a game, used until (or unless) Claude writes one. */
export function gameWalkthrough(facts: GameFacts): Walkthrough {
  return {
    intro: intro(facts),
    moments: facts.moments.map((moment) => ({ ply: moment.ply, text: momentText(moment) })),
    closing: closing(facts),
  }
}

const PHASE_ADVICE = {
  opening: 'Know your first moves well and the rest of the game gets easier.',
  middlegame: 'Most points there go to tactics, so daily puzzle work pays off quickly.',
  endgame: 'Endgame training is coming to the app; until then, slow down when few pieces are left.',
} as const

export function weekTemplate(facts: WeekFacts): string {
  if (facts.gamesAnalysed === 0) {
    return `Welcome, ${facts.name}. Import your games and I will tell you where your points go and what to train. Until then, the plan below keeps your tactics sharp.`
  }
  const parts: string[] = [`${facts.name}, I have looked at ${plural(facts.gamesAnalysed, 'game')} of yours.`]
  if (facts.weakestPhase) {
    parts.push(`You give away the most in the ${facts.weakestPhase}. ${PHASE_ADVICE[facts.weakestPhase]}`)
  }
  const tactic = facts.missedTactics[0]
  if (tactic)
    parts.push(`The tactic you miss most is the ${tactic.tactic.toLowerCase()} (${tactic.count} times).`)
  const trouble = facts.timeTrouble
  if (trouble && trouble.inTimeTrouble > 0) {
    parts.push(
      `${trouble.inTimeTrouble} of your ${plural(trouble.mistakes, 'mistake')} came with little time on the clock.`,
    )
  }
  const conversion = facts.conversion
  if (conversion && conversion.winningGames > 0 && conversion.won < conversion.winningGames) {
    parts.push(
      `You reached a winning position in ${plural(conversion.winningGames, 'game')} but won ${conversion.won}: finishing games is worth practising.`,
    )
  }
  if (facts.plan.length > 0) parts.push('Today’s plan is built around exactly that.')
  return parts.join(' ')
}
