import { describe, expect, it } from 'vitest'
import type { RoundConfig, RoundResult } from './model'
import { accuracy, appendResult, isNewPersonalBest, personalBest, secondsPerSquare } from './stats'

let nextId = 0
const result = (overrides: Partial<RoundResult> = {}): RoundResult => ({
  id: `r${nextId++}`,
  mode: 'find',
  orientation: 'white',
  length: 30,
  survival: false,
  focus: 'all',
  showCoordinates: false,
  step: null,
  startedAt: 0,
  finishedAt: 30_000,
  correct: 10,
  mistakes: 0,
  scoring: 'one-try',
  ...overrides,
})

const config = (overrides: Partial<RoundConfig> = {}): RoundConfig => ({
  mode: 'find',
  orientation: 'white',
  length: 30,
  survival: false,
  focus: 'all',
  showCoordinates: false,
  step: null,
  ...overrides,
})

describe('appendResult', () => {
  it('prepends newest first and caps the history', () => {
    const history = [result({ id: 'old' })]
    const next = appendResult(history, result({ id: 'new' }), 1)
    expect(next.map((r) => r.id)).toEqual(['new'])
    expect(history).toHaveLength(1)
  })
})

describe('personalBest', () => {
  const history = [
    result({ correct: 14 }),
    result({ correct: 20, orientation: 'black' }),
    result({ correct: 25, mode: 'name' }),
    result({ correct: 30, length: 60 }),
    result({ correct: 17 }),
  ]

  it('only compares rounds with the same mode, orientation and length', () => {
    expect(personalBest(history, config())).toBe(17)
    expect(personalBest(history, config({ orientation: 'black' }))).toBe(20)
  })

  it('is null without comparable rounds', () => {
    expect(personalBest(history, config({ mode: 'name', orientation: 'black', length: 60 }))).toBeNull()
  })

  it('is null for untimed rounds', () => {
    expect(personalBest([result({ length: 0 })], config({ length: 0 }))).toBeNull()
  })

  it('keeps rounds with board labels apart', () => {
    const rounds = [result({ correct: 40, showCoordinates: true }), result({ correct: 12 })]
    expect(personalBest(rounds, config())).toBe(12)
    expect(personalBest(rounds, config({ showCoordinates: true }))).toBe(40)
  })

  it('keeps weak-square rounds apart', () => {
    const rounds = [result({ correct: 9, focus: 'weak' }), result({ correct: 12 })]
    expect(personalBest(rounds, config({ focus: 'weak' }))).toBe(9)
  })

  it('ranks survival rounds on their own, though they have no length', () => {
    const rounds = [result({ correct: 31, length: 0, survival: true }), result({ correct: 12, length: 0 })]
    expect(personalBest(rounds, config({ length: 0, survival: true }))).toBe(31)
    expect(personalBest(rounds, config({ length: 0 }))).toBeNull()
  })

  it('ignores rounds scored under the old retry rules', () => {
    expect(personalBest([result({ correct: 50, scoring: 'retry' })], config())).toBeNull()
  })
})

describe('isNewPersonalBest', () => {
  it('requires beating the previous best', () => {
    expect(isNewPersonalBest(result({ correct: 11 }), 10)).toBe(true)
    expect(isNewPersonalBest(result({ correct: 10 }), 10)).toBe(false)
  })

  it('counts a first scoring round as a best', () => {
    expect(isNewPersonalBest(result({ correct: 1 }), null)).toBe(true)
    expect(isNewPersonalBest(result({ correct: 0 }), null)).toBe(false)
  })

  it('never applies to untimed rounds', () => {
    expect(isNewPersonalBest(result({ length: 0, correct: 50 }), null)).toBe(false)
  })
})

describe('accuracy', () => {
  it('rounds to a whole percentage', () => {
    expect(accuracy({ correct: 2, mistakes: 1 })).toBe(67)
  })

  it('is null without attempts', () => {
    expect(accuracy({ correct: 0, mistakes: 0 })).toBeNull()
  })
})

describe('secondsPerSquare', () => {
  it('divides elapsed time by correct answers', () => {
    expect(secondsPerSquare(result({ correct: 12 }))).toBe(2.5)
  })

  it('is null with no correct answers', () => {
    expect(secondsPerSquare(result({ correct: 0 }))).toBeNull()
  })
})
