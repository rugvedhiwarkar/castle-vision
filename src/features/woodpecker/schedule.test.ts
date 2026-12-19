import { describe, expect, it } from 'vitest'
import { createSet, recordAttempt, type WoodpeckerSet } from './model'
import { setsStore } from './persistence'
import {
  addDays,
  currentWeek,
  daysNeeded,
  describeDays,
  projectedFinish,
  streak,
  todayProgress,
  type Schedule,
} from './schedule'

// Local-time dates, so the tests hold in any time zone. 2026-11-09 is a Monday.
const at = (day: number, hour = 10) => new Date(2026, 10, day, hour).getTime()
const MONDAY = 9

const MON_TO_SAT: Schedule = { perDay: 3, days: [1, 2, 3, 4, 5, 6] }

const pool = Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`, rating: 1000 + i, themes: ['fork'] }))

const freshSet = (createdDay = MONDAY - 7): WoodpeckerSet =>
  createSet(
    pool,
    { name: 'Daily', size: 60, ratingRange: [1000, 1100], schedule: MON_TO_SAT },
    { rng: () => 0.5, now: at(createdDay, 8), id: 'daily' },
  )

/** Records `count` attempts on the given day. */
const solveOn = (set: WoodpeckerSet, day: number, count: number): WoodpeckerSet =>
  Array.from({ length: count }).reduce<WoodpeckerSet>(
    (current, _, i) => recordAttempt(current, { solved: true, ms: 1000 }, at(day, 9) + i),
    set,
  )

describe('todayProgress', () => {
  it('counts today’s attempts against the goal', () => {
    const set = solveOn(solveOn(freshSet(), MONDAY - 1, 5), MONDAY, 2)
    expect(todayProgress(set, MON_TO_SAT, at(MONDAY, 20))).toEqual({
      trainingDay: true,
      done: 2,
      goal: 3,
      met: false,
    })
  })

  it('knows rest days', () => {
    expect(todayProgress(freshSet(), MON_TO_SAT, at(MONDAY - 1)).trainingDay).toBe(false)
  })
})

describe('streak', () => {
  it('counts consecutive training days with the goal met, skipping rest days', () => {
    // Fri, Sat met; Sun is a rest day; Mon (today) met.
    let set = freshSet()
    set = solveOn(set, MONDAY - 3, 3)
    set = solveOn(set, MONDAY - 2, 3)
    set = solveOn(set, MONDAY, 3)
    expect(streak(set, MON_TO_SAT, at(MONDAY, 21))).toBe(3)
  })

  it('does not break on an unfinished today, but does on a missed day', () => {
    let set = freshSet()
    set = solveOn(set, MONDAY - 2, 3) // Saturday
    expect(streak(set, MON_TO_SAT, at(MONDAY, 12))).toBe(1)
    // Tuesday, with Monday missed:
    expect(streak(set, MON_TO_SAT, at(MONDAY + 1, 12))).toBe(0)
  })
})

describe('currentWeek', () => {
  it('runs Monday to Sunday and marks each day', () => {
    let set = freshSet()
    set = solveOn(set, MONDAY, 3)
    set = solveOn(set, MONDAY + 1, 1)
    const week = currentWeek(set, MON_TO_SAT, at(MONDAY + 3)) // Thursday
    expect(week.map((day) => day.status)).toEqual([
      'done',
      'partial',
      'missed',
      'today',
      'upcoming',
      'upcoming',
      'rest',
    ])
    expect(new Date(week[0]?.day ?? 0).getDay()).toBe(1)
  })
})

describe('projectedFinish', () => {
  it('counts forward over training days only', () => {
    // 10 puzzles at 3 a day from Saturday: Sat (3), Mon (6), Tue (9), Wed (12).
    expect(projectedFinish(10, MON_TO_SAT, at(MONDAY - 2))).toBe(addDays(at(MONDAY - 2), 4))
  })

  it('counts only what is left of today’s goal', () => {
    expect(projectedFinish(1, MON_TO_SAT, at(MONDAY), 3)).toBe(addDays(at(MONDAY), 1))
  })

  it('has no end without training days', () => {
    expect(projectedFinish(10, { perDay: 5, days: [] }, at(MONDAY))).toBeNull()
  })
})

describe('describeDays', () => {
  it('reads like a person would say it', () => {
    expect(describeDays([1, 2, 3, 4, 5, 6])).toBe('Mon–Sat')
    expect(describeDays([0, 1, 2, 3, 4, 5, 6])).toBe('every day')
    expect(describeDays([1, 3, 5])).toBe('Mon, Wed, Fri')
    expect(daysNeeded(300, { perDay: 20, days: [1] })).toBe(15)
  })
})

describe('stored sets', () => {
  it('migrates version 1 sets (no themes, schedule or attempt times)', () => {
    const memory = new Map<string, string>()
    const v1 = {
      v: 1,
      data: [
        {
          id: 'old',
          name: 'Old set',
          createdAt: 1,
          ratingRange: [800, 1300],
          targetCycles: 7,
          puzzleIds: ['a', 'b'],
          cycles: [{ startedAt: 1, completedAt: null, attempts: [{ solved: true, ms: 900 }] }],
        },
      ],
    }
    memory.set(setsStore.key, JSON.stringify(v1))
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
      removeItem: (key: string) => void memory.delete(key),
    }
    // A store bound to the in-memory storage, with the same schema and migration.
    const original = globalThis.localStorage
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
    try {
      const [set] = setsStore.get()
      expect(set).toMatchObject({ themes: [], schedule: null })
      expect(set?.cycles[0]?.attempts[0]).toEqual({ solved: true, ms: 900, at: null })
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { value: original, configurable: true })
    }
  })
})
