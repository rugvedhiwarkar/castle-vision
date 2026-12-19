import { describe, expect, it } from 'vitest'
import {
  acceptedSquares,
  askLabel,
  hasPassedStep,
  isStepOpen,
  PATH_PASS_MARK,
  PATH_QUESTIONS,
  PATH_STEPS,
  stepAfter,
  stepById,
} from './path'

describe('the path', () => {
  it('goes from files and ranks through the four quarters to the whole board', () => {
    expect(PATH_STEPS.map(({ id }) => id)).toEqual([
      'files',
      'ranks',
      'a1-d4',
      'e1-h4',
      'a5-d8',
      'e5-h8',
      'board',
    ])
    expect(stepById('a5-d8').squares).toHaveLength(16)
    expect(stepById('a5-d8').squares).toContain('d8')
    expect(stepById('a5-d8').squares).not.toContain('e5')
    expect(stepById('board').squares).toHaveLength(64)
  })

  it('asks for a pass mark that can be reached', () => {
    expect(PATH_PASS_MARK).toBeLessThanOrEqual(PATH_QUESTIONS)
  })
})

describe('questions', () => {
  it('writes each kind of question', () => {
    expect(askLabel('file', 'e4')).toBe('e-file')
    expect(askLabel('rank', 'e4')).toBe('rank 4')
    expect(askLabel('square', 'e4')).toBe('e4')
  })

  it('accepts the whole line for files and ranks', () => {
    expect(acceptedSquares('file', 'e4')).toHaveLength(8)
    expect(acceptedSquares('file', 'e4')).toContain('e8')
    expect(acceptedSquares('rank', 'e4')).toContain('a4')
    expect(acceptedSquares('square', 'e4')).toEqual(['e4'])
  })
})

describe('progress', () => {
  it('opens a step once all the earlier ones are passed', () => {
    expect(isStepOpen('files', [])).toBe(true)
    expect(isStepOpen('ranks', [])).toBe(false)
    expect(isStepOpen('ranks', ['files'])).toBe(true)
    expect(isStepOpen('a1-d4', ['ranks'])).toBe(false)
  })

  it('passes at the mark', () => {
    expect(hasPassedStep(PATH_PASS_MARK)).toBe(true)
    expect(hasPassedStep(PATH_PASS_MARK - 1)).toBe(false)
  })

  it('moves on after a pass, repeats after a fail and ends after the last step', () => {
    expect(stepAfter('files', PATH_PASS_MARK)).toBe('ranks')
    expect(stepAfter('files', 0)).toBe('files')
    expect(stepAfter('board', PATH_PASS_MARK)).toBeNull()
  })
})
