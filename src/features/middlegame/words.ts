import { moveInWords } from '@/features/endgames/playout/words'
import { lossInWords } from '@/features/principles/words'
import { applyMove, sansFrom } from '@/lib/chess/position'
import { parseUci } from '@/lib/chess/uci'
import type { IdeaExercise, IdeaVerdict } from './exercises'
import type { IdeaId } from './ideas'

/**
 * What the coach says in the course's exercises and puzzles (docs/plans/middlegame-course.md,
 * "Teaching"): short sentences, moves in words, the coach in the first person. The engine supplies
 * the facts; these templates only put them into words.
 */

/** The question above the board. It says what kind of move to look for, never which. */
export const IDEA_PROMPTS: Readonly<Record<IdeaId, string>> = {
  forcing: 'Scan checks, captures and threats. What’s the best move?',
  safe: 'One natural move here loses. Find a safe one.',
  candidates: 'Find two candidate moves, compare them, then play the better.',
  calculate: 'Follow each line to the end and count. What’s the best move?',
  plan: 'Find the weakness and the best squares. What’s your move?',
  save: 'You’re in trouble, but not lost. Find the move that holds.',
  'stop-threat': 'What do I threaten? Deal with it.',
  'open-file': 'Where does your rook belong?',
  'seventh-rank': 'Can a heavy piece get behind my pawns?',
  'weak-pawn': 'Which of my pawns is weak? Go after it.',
  outpost: 'Is there a strong square for your piece?',
  'worst-piece': 'Which of your pieces does least? Improve it.',
  luft: 'Your king is short of air. Do something about it.',
  'trade-attacker': 'Which of my pieces is dangerous? Get rid of it.',
}

const IDEA_REASONS: Readonly<Record<IdeaId, string>> = {
  forcing: 'The scan finds it: forcing moves come first.',
  safe: 'You checked what your move allows, and it holds.',
  candidates: 'You compared before you chose. That’s how the better move gets found.',
  calculate: 'You followed it to the end and the count came out right.',
  plan: 'That’s a plan: a target, and a piece heading for it.',
  save: 'You kept looking, and you found the way out.',
  'stop-threat': 'You saw my threat first. That’s the habit.',
  'open-file': 'A rook needs an open line to do its work.',
  'seventh-rank': 'Behind the pawns, a heavy piece attacks everything.',
  'weak-pawn': 'A weak pawn can’t be guarded by another pawn, so it ties my pieces down.',
  outpost: 'No pawn of mine can ever chase it from there.',
  'worst-piece': 'One bad piece can lose a game. Now it’s playing.',
  luft: 'Now the back rank can’t catch your king.',
  'trade-attacker': 'With that piece gone, my attack runs out of steam.',
}

/** Scores from here on are forced mates. */
const MATE_FROM = 9_000

const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

const sanOf = (fen: string, uci: string): string | null => sansFrom(fen, [parseUci(uci)])[0] ?? null

/** The trap's answer in words, when the player has just walked into it. */
function trapAnswer(exercise: IdeaExercise, played: string): string | null {
  const { trap, fen } = exercise
  if (!trap || sanOf(fen, trap.move) !== played || !trap.reply) return null
  const after = applyMove(fen, parseUci(trap.move))
  const reply = after && sanOf(after.fen, trap.reply)
  return reply ? moveInWords(reply) : null
}

export interface IdeaWords {
  exercise: IdeaExercise
  verdict: IdeaVerdict
  played: string
  shown: string | null
  helped: boolean
}

/** The coach's word on an answer. */
export function ideaRemark({ exercise, verdict, played, shown, helped }: IdeaWords): string {
  const move = capitalise(moveInWords(played))
  const instead = shown ? moveInWords(shown) : null
  const hint = helped ? ' You used a hint, so this one comes back later.' : ''
  switch (verdict.kind) {
    case 'right':
      return `${move}. Yes! ${IDEA_REASONS[exercise.idea]}${hint}`
    case 'playable':
      return instead
        ? `${move} is playable, but there was more to find. I’d play ${instead}.${hint}`
        : `${move} is playable.${hint}`
    case 'miss': {
      const answer = trapAnswer(exercise, played)
      if (answer)
        return `${move} is the natural move, and the mistake. I answer ${answer}.${instead ? ` The ${['safe', 'stop-threat', 'save'].includes(exercise.idea) ? 'safe' : 'better'} move was ${instead}.` : ''}${hint}`
      const best = Math.max(...Object.values(exercise.scores))
      const score =
        exercise.scores[Object.keys(exercise.scores).find((uci) => sanOf(exercise.fen, uci) === played) ?? '']
      const cost =
        best >= MATE_FROM && (score === undefined || score < MATE_FROM)
          ? 'it lets a forced mate slip away'
          : lossInWords(verdict.loss)
      return `${move}? Careful: ${cost}.${instead ? ` Better was ${instead}.` : ''}${hint}`
    }
  }
}

/** The coach's word after a puzzle. */
export const puzzleRemark = (solved: boolean, assisted: boolean): string =>
  solved
    ? 'Well found. Next one.'
    : assisted
      ? 'You had help, so this idea will come back in your review.'
      : 'Not this time. Look at the solution, and this idea will come back in your review.'
