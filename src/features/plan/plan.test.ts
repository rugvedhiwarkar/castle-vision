import { describe, expect, it } from 'vitest'
import type { Insights } from './insights'
import { allocate, buildPlan, weightsFor, type PlanInput } from './plan'

const NO_INSIGHTS: Insights = {
  gamesAnalysed: 0,
  phases: [],
  weakestPhase: null,
  missedThemes: [],
  timeTrouble: null,
  conversion: null,
}

const input = (overrides: Partial<PlanInput> = {}): PlanInput => ({
  minutes: 45,
  insights: NO_INSIGHTS,
  woodpecker: null,
  openings: { learnt: 0, due: 0, newAvailable: 0 },
  blunderPuzzles: 0,
  gameToReview: null,
  level: null,
  focus: [],
  ...overrides,
})

const total = (sessions: { minutes: number }[]) => sessions.reduce((sum, session) => sum + session.minutes, 0)

describe('allocate', () => {
  it('splits the time in five-minute steps that add up', () => {
    expect(allocate(45, [0.5, 0.2, 0.15, 0.15])).toEqual([25, 10, 5, 5])
    expect(allocate(30, [1])).toEqual([30])
    expect(allocate(20, [0.5, 0.2, 0.15, 0.15])).toEqual([5, 5, 5, 5])
  })

  it('gives every session at least one step, even when the budget is short', () => {
    expect(allocate(5, [1, 1, 1])).toEqual([5, 5, 5])
    expect(allocate(45, [])).toEqual([])
  })
})

describe('buildPlan', () => {
  it('fills the whole budget with puzzles when nothing else exists yet', () => {
    expect(buildPlan(input())).toEqual([
      {
        kind: 'puzzles',
        minutes: 45,
        title: 'Puzzles',
        detail: 'Rated puzzles near your level',
        to: '/puzzles',
        reason: '',
      },
    ])
  })

  it('shares the time between every area that has something to do', () => {
    const plan = buildPlan(
      input({
        woodpecker: { id: 's1', name: 'Forks', goal: 20, doneToday: 5 },
        openings: { learnt: 40, due: 6, newAvailable: 10 },
        blunderPuzzles: 3,
        gameToReview: { id: 'g', label: 'vs Rival', path: '/games/g' },
      }),
    )
    expect(plan.map(({ kind, minutes, detail }) => [kind, minutes, detail])).toEqual([
      ['woodpecker', 25, '5/20 puzzles today'],
      ['openings', 10, '6 moves due'],
      ['blunders', 5, '3 puzzles waiting'],
      ['game', 5, 'vs Rival'],
    ])
    expect(total(plan)).toBe(45)
  })

  it('leans towards the weakest phase and the tactic missed most', () => {
    const plan = buildPlan(
      input({
        insights: { ...NO_INSIGHTS, weakestPhase: 'opening', missedThemes: [{ theme: 'fork', count: 4 }] },
        openings: { learnt: 10, due: 0, newAvailable: 5 },
      }),
    )
    expect(plan).toEqual([
      expect.objectContaining({ kind: 'puzzles', title: 'Puzzles: Fork', to: '/puzzles?theme=fork' }),
      expect.objectContaining({
        kind: 'openings',
        title: 'Learn new opening moves',
        reason: 'Your games lose the most ground in the opening.',
      }),
    ])
    expect(plan[0]?.reason).toBe('You missed 4 forks in your games.')
    expect(plan[1]?.minutes).toBeGreaterThanOrEqual(15)
  })

  it('adds speed training when mistakes come in time trouble', () => {
    const plan = buildPlan(
      input({ insights: { ...NO_INSIGHTS, timeTrouble: { errors: 6, inTimeTrouble: 3 } } }),
    )
    expect(plan.map((session) => session.kind)).toEqual(['puzzles', 'storm'])
    expect(plan[1]?.reason).toBe('3 of your 6 mistakes came with little time left.')
    expect(total(plan)).toBe(45)
  })

  it('gives stronger players less tactics and more of everything else', () => {
    expect(weightsFor(null)).toEqual(weightsFor(1200))
    expect(weightsFor(1600).tactics).toBeLessThan(weightsFor(1200).tactics)
    expect(weightsFor(1600).game).toBeGreaterThan(weightsFor(1200).game)

    const facts = {
      openings: { learnt: 10, due: 0, newAvailable: 5 },
      gameToReview: { id: 'g', label: 'Your game', path: '/games/g' },
    }
    const tactics = (level: number | null) =>
      buildPlan(input({ ...facts, level })).find((session) => session.kind === 'puzzles')?.minutes ?? 0
    expect(tactics(1800)).toBeLessThan(tactics(900))
    expect(total(buildPlan(input({ ...facts, level: 1800 })))).toBe(45)
  })

  it('leans towards openings or tactics when the player asked for one of them', () => {
    const facts = {
      openings: { learnt: 10, due: 0, newAvailable: 5 },
      gameToReview: { id: 'g', label: 'Your game', path: '/games/g' },
    }
    const sessionOf = (focus: PlanInput['focus'], kind: string) =>
      buildPlan(input({ ...facts, focus })).find((session) => session.kind === kind)
    const minutesOf = (focus: PlanInput['focus'], kind: string) => sessionOf(focus, kind)?.minutes ?? 0
    expect(minutesOf(['openings'], 'openings')).toBeGreaterThan(minutesOf([], 'openings'))
    expect(minutesOf(['tactics', 'endgames'], 'puzzles')).toBeGreaterThan(minutesOf([], 'puzzles'))
    expect(minutesOf(['openings', 'tactics'], 'openings')).toBe(minutesOf([], 'openings'))
    expect(sessionOf(['openings'], 'openings')?.reason).toBe('You asked to work on your openings.')
  })
})
