import {
  FILES,
  randomSquare,
  RANKS,
  squareAt,
  type Color,
  type File,
  type Rank,
  type Square,
} from '@/lib/chess/square'
import { pick, shuffle, type Rng } from '@/lib/random'
import type { Attempt, DrillMode, Prompt, TargetFocus } from './model'
import { createDrillMove, type RealPositions } from './moveDrill'
import { askLabel, stepById, type PathStepId } from './path'
import { createQuiz } from './quiz'
import { pickWeakSquare, recordAttempts, type SquareRecords } from './squareStats'

/** Weak-square rounds leave this many recent squares alone, so two weak squares can't ping-pong. */
const REPEAT_GAP = 4
const WRONG_CHOICES = 3

/**
 * The target and three wrong names, in random order. The wrong names are the mistakes people
 * really make: a neighbouring square, or the same square seen from the other side of the board.
 */
export function choiceOptions(target: Square, rng: Rng): Square[] {
  const file = FILES.indexOf(target.charAt(0) as File)
  const rank = RANKS.indexOf(target.charAt(1) as Rank)
  const mirrors = shuffle(
    [
      [7 - file, rank],
      [file, 7 - rank],
      [7 - file, 7 - rank],
    ] as const,
    rng,
  )
  const neighbours = shuffle(
    [
      [file - 1, rank],
      [file + 1, rank],
      [file, rank - 1],
      [file, rank + 1],
    ] as const,
    rng,
  )
  const [firstMirror, ...otherMirrors] = mirrors
  const candidates = [firstMirror, ...neighbours, ...otherMirrors].flatMap((position) => {
    const square = position ? squareAt(position[0], position[1]) : null
    return square ? [square] : []
  })
  return shuffle([target, ...new Set(candidates)].slice(0, WRONG_CHOICES + 1), rng)
}

export interface PromptRequest {
  mode: DrillMode
  focus: TargetFocus
  orientation: Color
  /** A beginner-path step limits the squares and says what counts as an answer. */
  step: PathStepId | null
  /** Real positions for the drills that show moves, once they have loaded. */
  positions: RealPositions | null
  records: SquareRecords
  /** This round's answers so far: they count at once in a weak-squares round. */
  attempts: readonly Attempt[]
  current: Square | null
  rng: Rng
}

function stepPrompt(id: PathStepId, current: Square | null, rng: Rng): Prompt {
  const { ask, squares } = stepById(id)
  // On a file or rank step, a new square on the same line would be the same question.
  const asked = current ? askLabel(ask, current) : null
  const target = pick(
    squares.filter((square) => askLabel(ask, square) !== asked),
    rng,
  )
  return { target, ask, choices: [], move: null, quiz: null }
}

/** Chooses what to ask next; never the square just asked. */
export function nextPrompt({
  mode,
  focus,
  orientation,
  step,
  positions,
  records,
  attempts,
  current,
  rng,
}: PromptRequest): Prompt {
  if (step !== null) return stepPrompt(step, current, rng)
  const recent = attempts.slice(-REPEAT_GAP).map(({ square }) => square)
  const target =
    focus === 'weak'
      ? pickWeakSquare(recordAttempts(records, attempts), current ? [...recent, current] : recent, rng)
      : randomSquare(rng, current ?? undefined)
  const move =
    mode === 'move' || mode === 'write' ? createDrillMove(target, orientation, rng, positions) : null
  const writeQuiz =
    mode === 'write' && move ? { question: 'Write this move', options: [], answer: move.san } : null
  return {
    target,
    ask: 'square',
    choices: mode === 'choice' ? choiceOptions(target, rng) : [],
    move,
    quiz: mode === 'blind' ? createQuiz(target, rng) : writeQuiz,
  }
}
