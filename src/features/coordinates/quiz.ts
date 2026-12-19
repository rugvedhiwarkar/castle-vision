import { SQUARES, squareShade, type Square } from '@/lib/chess/square'
import { pick, shuffle, type Rng } from '@/lib/random'
import { diagonalSquares, fileOf, knightSquares, rankOf } from './moveDrill'

/** A question answered without looking at a board. */
export interface SquareQuiz {
  question: string
  options: readonly string[]
  answer: string
}

const NEAR_DISTANCE = 2
const WRONG_SQUARES = 3

/** Compares written answers; check and mate signs are optional, as they are when speaking. */
const normalize = (text: string): string => text.trim().replace(/[+#!?]+$/, '')

export const matchesAnswer = (quiz: SquareQuiz, given: string | undefined): boolean =>
  given !== undefined && normalize(given) === normalize(quiz.answer)

function colourQuiz(target: Square): SquareQuiz {
  return {
    question: `Is ${target} light or dark?`,
    options: ['Light', 'Dark'],
    answer: squareShade(target) === 'light' ? 'Light' : 'Dark',
  }
}

/** The "no" squares share the target's colour, so colour alone doesn't give the answer away. */
function diagonalQuiz(target: Square, rng: Rng): SquareQuiz {
  const diagonal = diagonalSquares(target)
  const onDiagonal = rng() < 0.5
  const other = onDiagonal
    ? pick(diagonal, rng)
    : pick(
        SQUARES.filter(
          (square) =>
            square !== target && squareShade(square) === squareShade(target) && !diagonal.includes(square),
        ),
        rng,
      )
  return {
    question: `Do ${target} and ${other} share a diagonal?`,
    options: ['Yes', 'No'],
    answer: onDiagonal ? 'Yes' : 'No',
  }
}

/** The wrong squares are close by, where a knight seems as if it might land. */
function knightQuiz(target: Square, rng: Rng): SquareQuiz {
  const reachable = knightSquares(target)
  const answer = pick(reachable, rng)
  const near = SQUARES.filter(
    (square) =>
      square !== target &&
      !reachable.includes(square) &&
      Math.abs(fileOf(square) - fileOf(target)) <= NEAR_DISTANCE &&
      Math.abs(rankOf(square) - rankOf(target)) <= NEAR_DISTANCE,
  )
  return {
    question: `Which square can a knight on ${target} reach?`,
    options: shuffle([answer, ...shuffle(near, rng).slice(0, WRONG_SQUARES)], rng),
    answer,
  }
}

export function createQuiz(target: Square, rng: Rng): SquareQuiz {
  return pick([colourQuiz, diagonalQuiz, knightQuiz], rng)(target, rng)
}
