import { describe, expect, it } from 'vitest'
import { EASY_MS, gradeAnswer, isDue, review, type Memory } from './srs'

const NOW = Date.UTC(2026, 0, 1, 9)
const MINUTE = 60_000
const DAY = 86_400_000

const chain = (grades: Parameters<typeof review>[1][], start = NOW): Memory => {
  let memory: Memory | undefined
  let now = start
  for (const grade of grades) {
    memory = review(memory, grade, now)
    now = memory.dueAt
  }
  if (!memory) throw new Error('no grades')
  return memory
}

describe('review', () => {
  it('starts a newly learnt move on the 10-minute learning step', () => {
    const memory = review(undefined, 'good', NOW)
    expect(memory).toMatchObject({
      phase: 'learning',
      reps: 1,
      lapses: 0,
      introducedAt: NOW,
      lastReviewAt: NOW,
    })
    expect(memory.dueAt - NOW).toBe(10 * MINUTE)
  })

  it('brings a missed new move back within a minute', () => {
    expect(review(undefined, 'again', NOW).dueAt - NOW).toBe(MINUTE)
  })

  it('graduates to day-long intervals that grow with each success', () => {
    const graduated = chain(['good', 'good'])
    expect(graduated.phase).toBe('review')
    const first = graduated.dueAt - graduated.lastReviewAt
    expect(first).toBeGreaterThanOrEqual(DAY)
    const next = review(graduated, 'good', graduated.dueAt)
    expect(next.dueAt - next.lastReviewAt).toBeGreaterThan(first)
  })

  it('gives easy answers longer intervals than good ones', () => {
    const graduated = chain(['good', 'good'])
    const good = review(graduated, 'good', graduated.dueAt)
    const easy = review(graduated, 'easy', graduated.dueAt)
    expect(easy.dueAt).toBeGreaterThan(good.dueAt)
  })

  it('counts a lapse and relearns a forgotten move the same day', () => {
    const graduated = chain(['good', 'good', 'good'])
    const forgotten = review(graduated, 'again', graduated.dueAt)
    expect(forgotten).toMatchObject({ phase: 'relearning', lapses: 1, introducedAt: NOW })
    expect(forgotten.dueAt - forgotten.lastReviewAt).toBe(10 * MINUTE)
  })

  it('is deterministic', () => {
    expect(chain(['good', 'hard', 'good', 'again', 'easy'])).toEqual(
      chain(['good', 'hard', 'good', 'again', 'easy']),
    )
  })

  it('reports due moves', () => {
    const memory = review(undefined, 'good', NOW)
    expect(isDue(memory, NOW)).toBe(false)
    expect(isDue(memory, memory.dueAt)).toBe(true)
  })
})

describe('gradeAnswer', () => {
  it.each([
    [{ correct: false, hinted: false, ms: 1_000 }, 'again'],
    [{ correct: false, hinted: true, ms: 1_000 }, 'again'],
    [{ correct: true, hinted: true, ms: 1_000 }, 'hard'],
    [{ correct: true, hinted: false, ms: EASY_MS - 1 }, 'easy'],
    [{ correct: true, hinted: false, ms: EASY_MS }, 'good'],
  ] as const)('grades %j as %s', (answer, grade) => {
    expect(gradeAnswer(answer)).toBe(grade)
  })
})
