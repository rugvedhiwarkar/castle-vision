import { describe, expect, it } from 'vitest'
import { migrateHistory, migrateSettings, migrateSquareBook } from './persistence'

describe('migrateSettings', () => {
  it('adds the new options to version 1 settings', () => {
    expect(migrateSettings({ mode: 'name' }, 1)).toEqual({
      mode: 'name',
      focus: 'all',
      speakAnswers: true,
      survival: false,
    })
  })

  it('keeps what a newer version already saved', () => {
    expect(migrateSettings({ focus: 'weak', speakAnswers: false }, 2)).toEqual({
      focus: 'weak',
      speakAnswers: false,
      survival: false,
    })
  })

  it('discards anything else', () => {
    expect(migrateSettings('nonsense', 1)).toBeUndefined()
    expect(migrateSettings({}, 9)).toBeUndefined()
  })
})

describe('migrateSquareBook', () => {
  it('keeps saved squares and adds the moves drill', () => {
    const saved = { white: { e4: [{ ms: 900, correct: true }] }, black: {} }
    expect(migrateSquareBook({ find: saved }, 1)).toMatchObject({
      find: saved,
      move: { white: {}, black: {} },
      blind: { white: {}, black: {} },
    })
  })

  it('discards anything else', () => {
    expect(migrateSquareBook(null, 1)).toBeUndefined()
  })
})

describe('migrateHistory', () => {
  it('keeps old rounds, marked with the rules they were played under', () => {
    expect(migrateHistory([{ id: 'r1', correct: 20 }], 1)).toEqual([
      {
        id: 'r1',
        correct: 20,
        focus: 'all',
        showCoordinates: false,
        scoring: 'retry',
        survival: false,
        step: null,
      },
    ])
  })

  it('leaves the scoring of version 2 rounds alone', () => {
    expect(migrateHistory([{ id: 'r2', scoring: 'one-try', focus: 'weak' }], 2)).toEqual([
      { id: 'r2', scoring: 'one-try', focus: 'weak', showCoordinates: false, survival: false, step: null },
    ])
  })

  it('discards anything else', () => {
    expect(migrateHistory({}, 1)).toBeUndefined()
  })
})
