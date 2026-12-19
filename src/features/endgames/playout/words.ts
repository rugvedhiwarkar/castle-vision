import type { PlayoutGoal } from '../catalogue'
import type { DrillVerdict } from '../drills/drills'
import type { Grade, MistakeReason } from './judge'

/**
 * What Viktor says during a play-out. The course's script rules apply (docs/plans/vienna-course.md,
 * "Scripts"): short sentences, moves in words, Viktor in the first person as the defender. The
 * facts come from the tablebase; these templates only put them into words.
 */

const PIECES: Readonly<Record<string, string>> = {
  K: 'king',
  Q: 'queen',
  R: 'rook',
  B: 'bishop',
  N: 'knight',
}

/** A move in words: "rook to d4", "king takes e5", "pawn to e8, making a queen", with check or mate. */
export function moveInWords(san: string): string {
  const ending = san.endsWith('#') ? ', checkmate' : san.endsWith('+') ? ', check' : ''
  const body = san.replace(/[+#!?]+$/, '')
  const promotion = /=([QRBN])$/.exec(body)
  const plain = promotion ? body.slice(0, -2) : body
  const target = plain.slice(-2)
  const capture = plain.includes('x')
  const piece = PIECES[plain.charAt(0)] ?? 'pawn'
  const made = promotion ? `, making a ${PIECES[promotion[1] ?? 'Q'] ?? 'queen'}` : ''
  return `${piece} ${capture ? 'takes' : 'to'} ${target}${made}${ending}`
}

/** The name of the piece (by FEN letter) a move would capture. */
export const pieceName = (letter: string): string => PIECES[letter.toUpperCase()] ?? 'pawn'

/** Mate in so many moves, from a distance in plies for the side to move. */
export const movesToMate = (plies: number): number => Math.ceil(Math.abs(plies) / 2)

export function openingRemark(method: string, goal: PlayoutGoal, mateInPlies: number | null): string {
  if (goal.kind === 'mate' && mateInPlies !== null && mateInPlies > 0) {
    return `${method} With best play, this is mate in ${movesToMate(mateInPlies)}.`
  }
  return method
}

export interface MistakeFacts {
  reason: MistakeReason
  goal: PlayoutGoal
  /** My best reply, in SAN, and the piece it captures (FEN letter), if any. */
  reply: { san: string; captures: string | null } | null
  /** A move that would have kept the result, in SAN. */
  better: string | null
}

export function mistakeRemark({ reason, goal, reply, better }: MistakeFacts): string {
  const holding = goal.kind === 'hold'
  let what: string
  if (reason === 'stalemate') {
    what =
      'Stalemate! My king has no move and is not in check, so it is a draw. Always leave my king a square.'
  } else if (reason === 'fifty-moves') {
    what =
      'That still wins on the board, but too slowly. Fifty moves in a row without a capture or a pawn move make a draw.'
  } else if (reply?.captures) {
    const lost = pieceName(reply.captures)
    what = holding
      ? `That drops your ${lost}. After ${moveInWords(reply.san)}, I win.`
      : `That leaves your ${lost} where I can take it. After ${moveInWords(reply.san)}, the win is gone.`
  } else if (holding || reason === 'loss') {
    what = holding
      ? 'That loses. Now I can force the win.'
      : 'That even loses! With best play, I win from here.'
  } else {
    what = 'That lets the win slip away. With best play from here, it is only a draw.'
  }
  const advice = better ? ` Better was ${moveInWords(better)}.` : ''
  return `${what}${advice} Have another go.`
}

export function finishRemark(
  goal: PlayoutGoal,
  result: Grade,
  playerMoves: number,
  par: number | null,
): string {
  if (goal.kind === 'hold') {
    return result === 'missed'
      ? 'Held in the end, but only on a second try. Have another go at a new position.'
      : 'Held! I could not get anywhere against that defence.'
  }
  const done =
    goal.kind === 'mate'
      ? 'Mate'
      : goal.kind === 'capture'
        ? 'The pawn is yours, and the win is safe'
        : 'Promoted, and the win is safe'
  const count = `${playerMoves} ${playerMoves === 1 ? 'move' : 'moves'}`
  if (result === 'missed') return `${done}, in ${count}, but only after a mistake. Try a fresh position.`
  if (result === 'clean') {
    return par !== null && playerMoves <= par
      ? `${done} in ${count}: as fast as it gets. Clean!`
      : `${done} in ${count}, close to the fastest way. Clean!`
  }
  return `${done} in ${count}. It works, but it took a while: ${par ?? 'fewer'} moves would do.`
}

/** What the drill asks for. */
export function drillPrompt(goal: PlayoutGoal): string {
  switch (goal.kind) {
    case 'mate':
      return 'find the fastest way to mate'
    case 'promote':
      return 'find a move that keeps the win'
    case 'hold':
      return 'find a move that holds the draw'
    case 'capture':
      return 'find a move that keeps the win'
  }
}

export interface DrillFacts {
  verdict: DrillVerdict
  goal: PlayoutGoal
  /** The fastest good move, in SAN. */
  best: string | null
  /** For a spoiling move: why, and my best reply. */
  mistake: MistakeFacts | null
}

/** Viktor's word on a drill answer. */
export function drillRemark({ verdict, goal, best, mistake }: DrillFacts): string {
  const bestWords = best ? moveInWords(best) : null
  switch (verdict.kind) {
    case 'best':
      return goal.kind === 'hold' ? 'Yes, that holds.' : 'Right, that is the move.'
    case 'slower':
      return `That wins too, but ${bestWords ?? 'another move'} was quicker.`
    case 'too-slow':
      return `That still wins, but far too slowly. ${bestWords ? `${capitalise(bestWords)} gets there much faster.` : ''}`.trim()
    case 'spoils':
      return mistake
        ? mistakeRemark(mistake).replace(/ Have another go\.$/, '')
        : `Not that one. ${bestWords ? `The move was ${bestWords}.` : ''}`.trim()
  }
}

const capitalise = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`
