import { describe, expect, it } from 'vitest'
import { greeting, todayTasks, trainingStreak, weeklyMovers } from './summary'

const DAY = 86_400_000
/** Noon on a Wednesday, local time. */
const NOW = new Date(2026, 10, 11, 12, 0).getTime()
const daysAgo = (n: number, hour = 10) => new Date(2026, 10, 11 - n, hour, 0).getTime()

describe('greeting', () => {
  it('greets by the time of day', () => {
    expect(greeting('Asha', new Date(2026, 0, 1, 8).getTime())).toBe('Good morning, Asha')
    expect(greeting('Asha', new Date(2026, 0, 1, 14).getTime())).toBe('Good afternoon, Asha')
    expect(greeting('Asha', new Date(2026, 0, 1, 21).getTime())).toBe('Good evening, Asha')
    expect(greeting('Asha', new Date(2026, 0, 1, 2).getTime())).toBe('Good evening, Asha')
  })
})

describe('trainingStreak', () => {
  it('counts days in a row up to today', () => {
    expect(trainingStreak([daysAgo(0), daysAgo(1), daysAgo(1, 20), daysAgo(2), daysAgo(4)], NOW)).toEqual({
      days: 3,
      trainedToday: true,
    })
  })

  it('keeps yesterday’s streak alive while today is still open', () => {
    expect(trainingStreak([daysAgo(1), daysAgo(2)], NOW)).toEqual({ days: 2, trainedToday: false })
  })

  it('is broken by a missed day, and ignores the future', () => {
    expect(trainingStreak([daysAgo(2), daysAgo(3)], NOW)).toEqual({ days: 0, trainedToday: false })
    expect(trainingStreak([NOW + DAY], NOW).days).toBe(0)
  })
})

describe('todayTasks', () => {
  const base = {
    woodpecker: [],
    openings: { learnt: 0, due: 0 },
    blunderPuzzles: 0,
    games: { imported: 3, waiting: 0 },
  }

  it('lists each area’s goal for today and ticks the finished ones', () => {
    const tasks = todayTasks({
      woodpecker: [
        { id: 's1', name: 'Forks', done: 20, goal: 20 },
        { id: 's2', name: 'Pins', done: 4, goal: 10 },
      ],
      openings: { learnt: 30, due: 1 },
      blunderPuzzles: 2,
      games: { imported: 3, waiting: 1 },
    })
    expect(tasks.map(({ id, detail, done }) => [id, detail, done])).toEqual([
      ['woodpecker:s1', '20/20 puzzles today', true],
      ['woodpecker:s2', '4/10 puzzles today', false],
      ['openings', '1 move due', false],
      ['blunders', '2 puzzles to fix', false],
    ])
  })

  it('suggests importing games until there are some, and skips openings not started', () => {
    expect(todayTasks({ ...base, games: { imported: 0, waiting: 0 } }).map((task) => task.id)).toEqual([
      'games',
    ])
    expect(todayTasks({ ...base, openings: { learnt: 5, due: 0 } })).toEqual([
      expect.objectContaining({ id: 'openings', detail: 'Nothing due', done: true }),
    ])
  })
})

describe('weeklyMovers', () => {
  it('compares this week with the week before', () => {
    const movers = weeklyMovers(
      {
        puzzleRounds: [
          { at: daysAgo(1), rating: 1260 },
          { at: daysAgo(3), rating: 1230 },
          { at: daysAgo(9), rating: 1200 },
        ],
        puzzleRating: 1260,
        gameAccuracies: [
          { at: daysAgo(2), accuracy: 80 },
          { at: daysAgo(10), accuracy: 70 },
        ],
        solvedAt: [daysAgo(1), daysAgo(2), daysAgo(8)],
        learntAt: [daysAgo(1)],
      },
      NOW,
    )
    expect(movers).toEqual([
      { id: 'puzzle-rating', label: 'Puzzle rating', value: 1260, unit: '', change: 60 },
      { id: 'accuracy', label: 'Game accuracy', value: 80, unit: '%', change: 10 },
      { id: 'solved', label: 'Puzzles solved', value: 2, unit: '', change: 1 },
    ])
  })

  it('leaves out areas without activity this week', () => {
    const movers = weeklyMovers(
      {
        puzzleRounds: [{ at: daysAgo(20), rating: 1500 }],
        puzzleRating: 1500,
        gameAccuracies: [],
        solvedAt: [],
        learntAt: [daysAgo(0)],
      },
      NOW,
    )
    expect(movers).toEqual([{ id: 'learnt', label: 'Opening moves learnt', value: 1, unit: '', change: 1 }])
  })
})
