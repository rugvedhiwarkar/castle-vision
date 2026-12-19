import { describe, expect, it } from 'vitest'
import { SQUARES, squareShade } from '@/lib/chess/square'
import { seededRng } from '@/lib/random'
import { diagonalSquares, knightSquares } from './moveDrill'
import { createQuiz, matchesAnswer, type SquareQuiz } from './quiz'

/** Runs quizzes for every square, keeping those whose question contains `text`. */
function quizzes(text: string) {
  const rng = seededRng(21)
  return SQUARES.flatMap((target) =>
    Array.from({ length: 12 }, () => ({ target, quiz: createQuiz(target, rng) })).filter(({ quiz }) =>
      quiz.question.includes(text),
    ),
  )
}

describe('createQuiz', () => {
  it('always offers its answer, and never the same option twice', () => {
    const rng = seededRng(20)
    for (const target of SQUARES) {
      const { options, answer } = createQuiz(target, rng)
      expect(options).toContain(answer)
      expect(new Set(options).size).toBe(options.length)
    }
  })

  it('gets square colours right', () => {
    const found = quizzes('light or dark')
    expect(found.length).toBeGreaterThan(0)
    for (const { target, quiz } of found) {
      expect(quiz.answer.toLowerCase()).toBe(squareShade(target))
    }
  })

  it('gets shared diagonals right, with both answers coming up', () => {
    const found = quizzes('share a diagonal')
    expect(new Set(found.map(({ quiz }) => quiz.answer))).toEqual(new Set(['Yes', 'No']))
    for (const { target, quiz } of found) {
      const other = quiz.question.match(/and ([a-h][1-8])/)?.[1] as (typeof SQUARES)[number]
      expect(other).not.toBe(target)
      expect(squareShade(other)).toBe(squareShade(target))
      expect(diagonalSquares(target).includes(other)).toBe(quiz.answer === 'Yes')
    }
  })

  it('offers exactly one square a knight can reach', () => {
    const found = quizzes('knight')
    expect(found.length).toBeGreaterThan(0)
    for (const { target, quiz } of found) {
      const reachable = knightSquares(target)
      expect(quiz.options).toHaveLength(4)
      expect(quiz.options.filter((option) => (reachable as string[]).includes(option))).toEqual([quiz.answer])
    }
  })
})

describe('matchesAnswer', () => {
  const quiz: SquareQuiz = { question: '', options: [], answer: 'Nf3+' }

  it('does not mind a missing check sign or spaces', () => {
    expect(matchesAnswer(quiz, ' Nf3 ')).toBe(true)
    expect(matchesAnswer(quiz, 'Nf3+')).toBe(true)
  })

  it('keeps capitals, which tell a bishop from the b-pawn', () => {
    expect(matchesAnswer(quiz, 'nf3')).toBe(false)
    expect(matchesAnswer(quiz, undefined)).toBe(false)
  })
})
