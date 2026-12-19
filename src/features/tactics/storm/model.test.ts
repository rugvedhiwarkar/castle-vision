import { describe, expect, it } from 'vitest'
import { seededRng } from '@/lib/random'
import type { Puzzle } from '../puzzle'
import {
  buildStormRun,
  comboBonusMs,
  initialStormState,
  MISTAKE_PENALTY_MS,
  nextComboMilestone,
  remainingMs,
  STORM_DURATION_MS,
  stormReducer,
  summarizeStorm,
  type StormAction,
  type StormState,
} from './model'

const run = Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, rating: 800 + i * 100 }))

const correct = (at: number): StormAction => ({ type: 'correct-move', at })

const play = (actions: readonly StormAction[], state: StormState = initialStormState(run)) =>
  actions.reduce(stormReducer, state)

describe('combo bonuses', () => {
  it('awards time at each milestone, then every ten moves', () => {
    expect(comboBonusMs(4)).toBe(0)
    expect(comboBonusMs(5)).toBe(3000)
    expect(comboBonusMs(12)).toBe(5000)
    expect(comboBonusMs(20)).toBe(7000)
    expect(comboBonusMs(30)).toBe(10_000)
    expect(comboBonusMs(35)).toBe(0)
    expect(comboBonusMs(40)).toBe(10_000)
  })

  it('names the next milestone for the meter', () => {
    expect(nextComboMilestone(0)).toEqual({ at: 5, from: 0, seconds: 3 })
    expect(nextComboMilestone(5)).toEqual({ at: 12, from: 5, seconds: 5 })
    expect(nextComboMilestone(33)).toEqual({ at: 40, from: 30, seconds: 10 })
  })
})

describe('stormReducer', () => {
  it('starts the clock with the first puzzle', () => {
    const state = play([{ type: 'puzzle-started', at: 1000 }])
    expect(state.phase).toBe('playing')
    expect(state.deadline).toBe(1000 + STORM_DURATION_MS)
  })

  it('scores solves, builds combos and earns time', () => {
    const state = play([
      { type: 'puzzle-started', at: 0 },
      correct(1),
      correct(2),
      correct(3),
      correct(4),
      correct(5),
      { type: 'puzzle-finished', at: 6, solved: true },
      { type: 'advance', at: 7 },
    ])
    expect(state.combo).toBe(5)
    expect(state.deadline).toBe(STORM_DURATION_MS + 3000)
    expect(state.index).toBe(1)
    expect(summarizeStorm(state).score).toBe(1)
  })

  it('takes time and the combo for a mistake', () => {
    const state = play([
      { type: 'puzzle-started', at: 0 },
      { type: 'correct-move', at: 1 },
      { type: 'puzzle-finished', at: 2, solved: false },
    ])
    expect(state.combo).toBe(0)
    expect(state.errors).toBe(1)
    expect(state.deadline).toBe(STORM_DURATION_MS - MISTAKE_PENALTY_MS)
    expect(state.results[0]).toMatchObject({ puzzleId: 'p0', solved: false })
  })

  it('ends when time runs out, and ignores later moves', () => {
    const state = play([
      { type: 'puzzle-started', at: 0 },
      { type: 'tick', at: STORM_DURATION_MS },
      { type: 'correct-move', at: STORM_DURATION_MS + 1 },
    ])
    expect(state.phase).toBe('over')
    expect(state.moves).toBe(0)
    expect(remainingMs(state, STORM_DURATION_MS + 5000)).toBe(0)
  })

  it('ends when the run is exhausted or the player stops', () => {
    const finishAll = run.flatMap((_, i): StormAction[] => [
      { type: 'puzzle-finished', at: i * 10 + 1, solved: true },
      { type: 'advance', at: i * 10 + 2 },
    ])
    expect(play([{ type: 'puzzle-started', at: 0 }, ...finishAll]).phase).toBe('over')
    expect(
      play([
        { type: 'puzzle-started', at: 0 },
        { type: 'end', at: 5 },
      ]).phase,
    ).toBe('over')
  })

  it('records a finished puzzle only once', () => {
    const state = play([
      { type: 'puzzle-started', at: 0 },
      { type: 'puzzle-finished', at: 1, solved: true },
      { type: 'puzzle-finished', at: 2, solved: false },
    ])
    expect(state.results).toHaveLength(1)
  })
})

describe('buildStormRun', () => {
  const pool: Puzzle[] = Array.from({ length: 400 }, (_, i) => ({
    id: `q${i}`,
    fen: '8/8/8/8/8/8/8/K6k w - - 0 1',
    moves: ['a1a2', 'h1h2'],
    rating: 500 + i * 5,
    themes: [],
  }))

  it('rises in rating without repeating a puzzle', () => {
    const built = buildStormRun(pool, seededRng(7), 40)
    expect(built).toHaveLength(40)
    expect(new Set(built.map((puzzle) => puzzle.id)).size).toBe(40)
    expect(built.at(-1)?.rating ?? 0).toBeGreaterThan(built[0]?.rating ?? 0)
  })
})
