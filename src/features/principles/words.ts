import { moveInWords } from '@/features/endgames/playout/words'
import { MATE_SCORE, type ExerciseVerdict } from './judge'
import { principleById, type PrincipleId } from './catalogue'

/**
 * What Viktor says in the opening exercises and play-outs. The course's teaching rules apply
 * (docs/plans/opening-principles-course.md, "Teaching"): short sentences for 400–1200 players,
 * moves in words, Viktor in the first person. The engine supplies the facts; these templates
 * only put them into words.
 */

/** The question an exercise asks, from its first rule. */
export const EXERCISE_PROMPTS: Readonly<Record<PrincipleId, string>> = {
  'centre-pawn': 'Find a move that puts a pawn in the centre.',
  'aim-centre': 'Find a move that aims at the centre.',
  develop: 'Bring out a knight or a bishop, towards the centre.',
  castle: 'Get your king to safety.',
  'one-move-per-piece': 'Find a move that brings a new piece into the game.',
  'queen-home': 'Develop your army, and keep the queen at home.',
  'few-pawns': 'Find a useful move. Not every pawn needs to move.',
  'f-pawn': 'Find a good move that leaves the f-pawn alone.',
  'connect-rooks': 'Finish your development.',
  'guard-f7': 'Something is aimed at your weak square. Deal with it.',
  loose: 'Look first: is anything loose? Then move.',
  'why-free': 'Something looks free. Is it?',
  punish: 'Your opponent broke a rule. Punish it.',
  'safe-material': 'Is there something safe to take?',
  'count-tempi': 'Count the moves each side has spent. Then make yours count.',
  'open-when-ahead': 'Who is further ahead in development? Play the move that uses it.',
  'closed-when-behind': 'Count the pieces out on each side. Then choose your move.',
  'gambit-pawn': 'A pawn is on offer, or already taken. What now?',
  'count-grab': 'There is a pawn to take. Count what it costs, then decide.',
  'attack-centre': 'Look at the centre. Who controls it, and how do you challenge it?',
  'pawns-point': 'Look where the pawns point. Find the move that plays there.',
  'fianchetto-pawns': 'Find a good move. Think about the bishop on the long diagonal.',
  'bishop-colour': 'Look at the bishops and the pawns. Find the move that helps yours.',
  'cramped-trades': 'Who has more space? Find the move that fits.',
  'bishop-pair': 'Find a good move, and think about which pieces to keep.',
  'calculate-conflict': 'Two rules point different ways here. Calculate, then move.',
  'opposite-castling': 'Look at both kings. Find the move that wins the race.',
  'move-order': 'Find the move that keeps your opponent’s best set-up out.',
  'read-pawns': 'Read the pawns. What plan do they ask for? Play its first move.',
  'understand-openings': 'You know this structure. Play the move its plan calls for.',
}

/** Why each rule works, in a sentence: what Viktor adds when a move follows it. */
export const RULE_REASONS: Readonly<Record<PrincipleId, string>> = {
  'centre-pawn': 'A pawn in the centre takes space and opens lines for your pieces.',
  'aim-centre': 'Pieces that look at the centre are ready to go anywhere.',
  develop: 'Every piece you bring out is another one in the fight.',
  castle: 'Your king is tucked away, and your rook can join the game.',
  'one-move-per-piece': 'Every move brings a new piece into play.',
  'queen-home': 'Your queen is too valuable to be chased around early.',
  'few-pawns': 'Pawn moves don’t develop pieces, so only make the ones you need.',
  'f-pawn': 'The f-pawn guards your king. Moving it opens a door.',
  'connect-rooks': 'Once the rooks see each other, the opening is done.',
  'guard-f7': 'f7 is guarded only by the king at the start. That makes it weak.',
  loose: 'Loose pieces drop off. Checking first saves games.',
  'why-free': 'When something is free, there is often a reason.',
  punish: 'You gain time while your opponent loses it.',
  'safe-material': 'Safe material is worth more than any rule of thumb.',
  'count-tempi': 'Time is material in the opening: every move you save is a piece in play.',
  'open-when-ahead': 'Open lines let your extra pieces reach the enemy king before his can help.',
  'closed-when-behind': 'Closed lines give you the moves you need to catch up.',
  'gambit-pawn': 'A pawn is worth keeping only if your pieces can still come out.',
  'count-grab': 'A pawn grabbed with three moves of time can cost you the game.',
  'attack-centre': 'A centre left alone becomes a wall; hit it before it squashes you.',
  'pawns-point': 'Pawn chains point at the side where you have more room to attack.',
  'fianchetto-pawns': 'The pawns in front of the bishop guard your king and keep the diagonal strong.',
  'bishop-colour': 'Pawns on the other colour leave your bishop free and guard the squares it can’t.',
  'cramped-trades': 'Every trade gives the pieces that are left more room.',
  'bishop-pair': 'Two bishops sweep both colours once the lines are open.',
  'calculate-conflict': 'When rules disagree, only the moves on the board can decide.',
  'opposite-castling': 'With the kings on opposite sides, the faster attack wins.',
  'move-order': 'The right order takes away your opponent’s best options before they arrive.',
  'read-pawns': 'The pawns change slowly, so the plan they ask for lasts the whole middlegame.',
  'understand-openings': 'A plan you understand beats a line you only remember.',
}

/** A loss in centipawns, in words a beginner can picture. */
export function lossInWords(loss: number): string {
  if (loss >= MATE_SCORE - 100) return 'it lets me give checkmate'
  if (loss >= 800) return 'it gives away a lot: more than a piece'
  if (loss >= 400) return 'it gives away about a piece'
  if (loss >= 150) return 'it gives away two or three pawns’ worth'
  return 'it gives away about a pawn'
}

export interface ExerciseWords {
  verdict: ExerciseVerdict
  /** The move played and the one Viktor shows instead, in SAN. */
  played: string
  shown: string | null
  helped: boolean
}

/** Viktor's word on an exercise answer. */
export function exerciseRemark({ verdict, played, shown, helped }: ExerciseWords): string {
  const move = capitalise(moveInWords(played))
  const instead = shown ? moveInWords(shown) : null
  const hint = helped ? ' You used a hint, so this one comes back later.' : ''
  switch (verdict.kind) {
    case 'right':
      return `${move}. Yes! ${RULE_REASONS[verdict.principle]}${hint}`
    case 'playable':
      return instead
        ? `${move} is playable, but it doesn’t follow the rule. I’d play ${instead}.${hint}`
        : `${move} is playable.${hint}`
    case 'miss': {
      const cost = verdict.loss === Infinity ? 'it costs too much' : lossInWords(verdict.loss)
      const rule = verdict.principle
        ? ` It follows the rule, but rules are guides, not laws. Here ${cost}.`
        : ` Careful: ${cost}.`
      return `${move}?${rule}${instead ? ` Better was ${instead}.` : ''}${hint}`
    }
  }
}

/** Viktor's word when a play-out move breaks a rule badly enough to stop the game. */
export const ruleStopRemark = (played: string, principle: PrincipleId, better: string | null): string =>
  `Stop there. ${capitalise(moveInWords(played))} breaks a rule: ${lowerFirst(principleById(principle).rule)} ${RULE_REASONS[principle]}${better ? ` Try ${moveInWords(better)}, or another move that follows the rule.` : ''}`

/** Viktor's word when a play-out move is a blunder. */
export const blunderStopRemark = (played: string, loss: number, threat: string | null): string =>
  `Wait. ${capitalise(moveInWords(played))}? ${capitalise(lossInWords(loss))}.${threat ? ` I would answer ${moveInWords(threat)}.` : ''} Look again.`

/** Viktor's word when a play-out move breaks a rule but the engine finds it fine. */
export const ruleNoteRemark = (played: string, principle: PrincipleId): string =>
  `${capitalise(moveInWords(played))} works here, but remember: ${lowerFirst(principleById(principle).rule)}`

const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1)
