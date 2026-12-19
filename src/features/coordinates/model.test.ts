import { describe, expect, it } from 'vitest'
import {
  IDLE,
  isStepComplete,
  readTypedSquare,
  roundReducer,
  summarizeRound,
  SURVIVAL_LIVES,
  survivalAllowanceMs,
  type ActiveRound,
  type Prompt,
  type RoundConfig,
  type RoundState,
} from './model'

const T0 = 1_700_000_000_000
const TIMED: RoundConfig = {
  mode: 'find',
  orientation: 'white',
  length: 30,
  survival: false,
  focus: 'all',
  showCoordinates: false,
  step: null,
}
const UNTIMED: RoundConfig = { ...TIMED, mode: 'name', orientation: 'black', length: 0 }
const E4: Prompt = { target: 'e4', ask: 'square', choices: [], move: null, quiz: null }
const B7: Prompt = { target: 'b7', ask: 'square', choices: [], move: null, quiz: null }

function running(config: RoundConfig = TIMED): ActiveRound {
  const state = roundReducer(IDLE, { type: 'start', config, prompt: E4, now: T0 })
  if (state.status !== 'running') throw new Error('expected a running round')
  return state
}

const missedRound = (): RoundState =>
  roundReducer(running(), { type: 'answer', square: 'd4', next: B7, now: T0 + 1000 })

describe('roundReducer', () => {
  describe('start', () => {
    it('begins a timed round with a deadline', () => {
      expect(running()).toEqual({
        status: 'running',
        ...TIMED,
        ...E4,
        startedAt: T0,
        deadline: T0 + 30_000,
        lives: null,
        promptedAt: T0,
        missed: null,
        chosen: null,
        correct: 0,
        mistakes: 0,
        attempts: [],
      })
    })

    it('begins an untimed round without a deadline', () => {
      expect(running(UNTIMED).deadline).toBeNull()
    })

    it('restarts from a finished round', () => {
      const finished: RoundState = {
        status: 'finished',
        result: summarizeRound(running(), T0 + 30_000, 'r1'),
        previousBest: null,
      }
      expect(roundReducer(finished, { type: 'start', config: TIMED, prompt: E4, now: T0 }).status).toBe(
        'running',
      )
    })
  })

  describe('answer', () => {
    it('scores a correct answer, times it and advances the target', () => {
      const next = roundReducer(running(), { type: 'answer', square: 'e4', next: B7, now: T0 + 1000 })
      expect(next).toMatchObject({
        correct: 1,
        mistakes: 0,
        target: 'b7',
        promptedAt: T0 + 1000,
        missed: null,
        attempts: [{ square: 'e4', ms: 1000, correct: true }],
      })
    })

    it('gives a wrong answer no second try: it records the miss and shows the answer', () => {
      expect(missedRound()).toMatchObject({
        correct: 0,
        mistakes: 1,
        target: 'e4',
        missed: 'd4',
        attempts: [{ square: 'e4', ms: 1000, correct: false }],
      })
    })

    it('ignores answers while a miss is being shown', () => {
      const state = missedRound()
      expect(roundReducer(state, { type: 'answer', square: 'e4', next: B7, now: T0 + 1100 })).toBe(state)
    })

    it('ignores answers after the deadline', () => {
      const state = running()
      expect(roundReducer(state, { type: 'answer', square: 'e4', next: B7, now: T0 + 30_000 })).toBe(state)
    })

    it('accepts answers at any time in untimed rounds', () => {
      const next = roundReducer(running(UNTIMED), {
        type: 'answer',
        square: 'e4',
        next: B7,
        now: T0 + 3_600_000,
      })
      expect(next).toMatchObject({ correct: 1 })
    })

    it('ignores answers when no round is running', () => {
      expect(roundReducer(IDLE, { type: 'answer', square: 'e4', next: B7, now: T0 })).toBe(IDLE)
    })
  })

  describe('answer in the moves drill', () => {
    const move = { fen: '', from: 'g1', to: 'e4', san: 'Ne4', dests: new Map() } as const
    const round = (): ActiveRound => ({ ...running({ ...TIMED, mode: 'move' }), move })

    it('accepts the right piece on the right square', () => {
      const next = roundReducer(round(), {
        type: 'answer',
        square: 'e4',
        from: 'g1',
        next: B7,
        now: T0 + 500,
      })
      expect(next).toMatchObject({ correct: 1, target: 'b7', move: null })
    })

    it('rejects another piece going to the right square', () => {
      const next = roundReducer(round(), {
        type: 'answer',
        square: 'e4',
        from: 'c3',
        next: B7,
        now: T0 + 500,
      })
      expect(next).toMatchObject({ correct: 0, mistakes: 1, missed: 'e4', target: 'e4' })
    })
  })

  describe('answer in the blind drill', () => {
    const quiz = { question: 'Is e4 light or dark?', options: ['Light', 'Dark'], answer: 'Light' }
    const round = (): ActiveRound => ({ ...running({ ...TIMED, mode: 'blind' }), quiz })

    it('judges the option picked', () => {
      const next = roundReducer(round(), {
        type: 'answer',
        square: 'e4',
        option: 'Light',
        next: B7,
        now: T0 + 1,
      })
      expect(next).toMatchObject({ correct: 1, target: 'b7', quiz: null })
    })

    it('remembers a wrong option until the next question', () => {
      const miss = roundReducer(round(), {
        type: 'answer',
        square: 'e4',
        option: 'Dark',
        next: B7,
        now: T0 + 1,
      })
      expect(miss).toMatchObject({ mistakes: 1, chosen: 'Dark', missed: 'e4' })
      expect(roundReducer(miss, { type: 'next', prompt: B7, now: T0 + 2 })).toMatchObject({ chosen: null })
    })
  })

  describe('next', () => {
    it('moves on after a miss and restarts the square timer', () => {
      expect(roundReducer(missedRound(), { type: 'next', prompt: B7, now: T0 + 1900 })).toMatchObject({
        target: 'b7',
        missed: null,
        promptedAt: T0 + 1900,
        mistakes: 1,
      })
    })

    it('does nothing unless a miss is being shown', () => {
      const state = running()
      expect(roundReducer(state, { type: 'next', prompt: B7, now: T0 })).toBe(state)
    })
  })

  describe('finish', () => {
    it('moves a running round to finished', () => {
      const result = summarizeRound(running(), T0 + 30_000, 'r1')
      expect(roundReducer(running(), { type: 'finish', result, previousBest: 4 })).toEqual({
        status: 'finished',
        result,
        previousBest: 4,
      })
    })

    it('is a no-op unless running', () => {
      const result = summarizeRound(running(), T0, 'r1')
      expect(roundReducer(IDLE, { type: 'finish', result, previousBest: null })).toBe(IDLE)
    })
  })

  it('resets to idle', () => {
    expect(roundReducer(running(), { type: 'reset' })).toBe(IDLE)
  })
})

describe('beginner path rounds', () => {
  const FILES_STEP: RoundConfig = { ...TIMED, length: 0, step: 'files', showCoordinates: true }
  const start = (): ActiveRound => ({ ...running(FILES_STEP), ask: 'file' })

  it('accepts any square on the asked file', () => {
    const next = roundReducer(start(), { type: 'answer', square: 'e8', next: B7, now: T0 + 1 })
    expect(next).toMatchObject({ correct: 1 })
  })

  it('rejects a square on another file', () => {
    const next = roundReducer(start(), { type: 'answer', square: 'd4', next: B7, now: T0 + 1 })
    expect(next).toMatchObject({ mistakes: 1, missed: 'd4' })
  })

  it('completes after the set number of questions', () => {
    const attempts = Array.from({ length: 15 }, () => ({ square: 'e4', ms: 1, correct: true }) as const)
    expect(isStepComplete({ ...start(), attempts })).toBe(true)
    expect(isStepComplete({ ...start(), attempts: attempts.slice(1) })).toBe(false)
    expect(isStepComplete({ ...running(), attempts })).toBe(false)
  })
})

describe('survival rounds', () => {
  const SURVIVAL: RoundConfig = { ...TIMED, length: 0, survival: true }
  const first = T0 + survivalAllowanceMs('find', 0)

  it('starts with three lives and a clock on the first square', () => {
    expect(running(SURVIVAL)).toMatchObject({ lives: SURVIVAL_LIVES, deadline: first })
  })

  it('gives less time as the score grows, down to a floor', () => {
    expect(survivalAllowanceMs('find', 10)).toBeLessThan(survivalAllowanceMs('find', 1))
    expect(survivalAllowanceMs('find', 1000)).toBe(survivalAllowanceMs('find', 500))
    expect(survivalAllowanceMs('find', 1000)).toBeGreaterThan(0)
  })

  it('restarts the clock after a right answer', () => {
    const next = roundReducer(running(SURVIVAL), { type: 'answer', square: 'e4', next: B7, now: T0 + 1000 })
    expect(next).toMatchObject({ correct: 1, deadline: T0 + 1000 + survivalAllowanceMs('find', 1), lives: 3 })
  })

  it('takes a life for a wrong answer and stops the clock while showing it', () => {
    const next = roundReducer(running(SURVIVAL), { type: 'answer', square: 'd4', next: B7, now: T0 + 1000 })
    expect(next).toMatchObject({ lives: 2, mistakes: 1, missed: 'd4', deadline: null })
    expect(roundReducer(next, { type: 'next', prompt: B7, now: T0 + 2000 })).toMatchObject({
      target: 'b7',
      deadline: T0 + 2000 + survivalAllowanceMs('find', 0),
    })
  })

  it('takes a life when the time runs out and shows the square', () => {
    expect(roundReducer(running(SURVIVAL), { type: 'timeout', now: first })).toMatchObject({
      lives: 2,
      mistakes: 1,
      missed: 'e4',
      attempts: [{ square: 'e4', ms: first - T0, correct: false }],
    })
  })

  it('ignores a timeout outside survival or during a miss', () => {
    const timed = running()
    expect(roundReducer(timed, { type: 'timeout', now: T0 })).toBe(timed)
    const showing = roundReducer(running(SURVIVAL), { type: 'timeout', now: first })
    expect(roundReducer(showing, { type: 'timeout', now: first + 1 })).toBe(showing)
  })

  it('records the real end time', () => {
    expect(summarizeRound(running(SURVIVAL), first + 500, 'r1').finishedAt).toBe(first + 500)
  })
})

describe('readTypedSquare', () => {
  it('reads a file, then a square, in either case', () => {
    expect(readTypedSquare('e')).toEqual({ file: 'e', square: null })
    expect(readTypedSquare('E4')).toEqual({ file: 'e', square: 'e4' })
  })

  it('ignores anything that cannot start or finish a square', () => {
    expect(readTypedSquare('')).toEqual({ file: null, square: null })
    expect(readTypedSquare('4')).toEqual({ file: null, square: null })
    expect(readTypedSquare('z4')).toEqual({ file: null, square: null })
    expect(readTypedSquare('e9')).toEqual({ file: 'e', square: null })
  })
})

describe('summarizeRound', () => {
  it('caps timed rounds at their deadline', () => {
    expect(summarizeRound(running(), T0 + 31_234, 'r1').finishedAt).toBe(T0 + 30_000)
  })

  it('uses the actual end time for untimed rounds', () => {
    expect(summarizeRound(running(UNTIMED), T0 + 99_000, 'r1').finishedAt).toBe(T0 + 99_000)
  })

  it('carries the round configuration, score and scoring rule', () => {
    const state = { ...running(), correct: 12, mistakes: 2 }
    expect(summarizeRound(state, T0 + 10_000, 'r1')).toEqual({
      id: 'r1',
      ...TIMED,
      startedAt: T0,
      finishedAt: T0 + 10_000,
      correct: 12,
      mistakes: 2,
      scoring: 'one-try',
    })
  })
})
