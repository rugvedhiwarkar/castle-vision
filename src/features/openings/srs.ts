import { dateChrono, defineScheduler, Rating } from 'ts-fsrs'
import {
  schedulerDesiredRetentionMiddleware,
  schedulerLearningStepsMiddleware,
  schedulerMaximumIntervalMiddleware,
  schedulerMonotonicIntervalMiddleware,
  schedulerScheduledDaysMiddleware,
  schedulerStatsMiddleware,
} from 'ts-fsrs/middlewares'
import { FSRS7_DEFAULT_WEIGHTS, FSRS7Model } from 'ts-fsrs/models/fsrs-7'

/**
 * Spaced repetition for repertoire moves, on FSRS-7 (ts-fsrs). The scheduler is the
 * library's default preset minus fuzzing, so a review's outcome depends only on its
 * inputs; and with explicit learning steps, so a move learnt or missed comes back within
 * the same session before it graduates to day-long intervals.
 */

export type Grade = 'again' | 'hard' | 'good' | 'easy'

export type MemoryPhase = 'learning' | 'review' | 'relearning'

/** A move's memory state as stored: plain numbers, timestamps in epoch milliseconds. */
export interface Memory {
  phase: MemoryPhase
  dueAt: number
  lastReviewAt: number
  /** When the move was first learnt; drives the daily new-move allowance. */
  introducedAt: number
  stability: number
  stabilityFast: number
  difficulty: number
  scheduledDays: number
  learningStep: number
  reps: number
  lapses: number
}

const LEARNING_STEPS = ['1m', '10m'] as const
const RELEARNING_STEPS = ['10m'] as const

const scheduler = defineScheduler({ model: FSRS7Model, chrono: dateChrono })
  .use(
    schedulerDesiredRetentionMiddleware,
    schedulerStatsMiddleware,
    schedulerScheduledDaysMiddleware,
    schedulerLearningStepsMiddleware,
    schedulerMaximumIntervalMiddleware,
    schedulerMonotonicIntervalMiddleware,
  )
  .create({
    config: {
      fractionalDays: true,
      weights: FSRS7_DEFAULT_WEIGHTS,
      enableShortTerm: true,
      desiredRetention: 0.9,
      learningSteps: [...LEARNING_STEPS],
      relearningSteps: [...RELEARNING_STEPS],
      // Keep the learning steps even when the model would graduate a move at once.
      allowModelOverride: false,
      maximumInterval: 36_500,
    },
  })

type SchedulerCard = ReturnType<typeof scheduler.newCard>

const RATINGS = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const

const PHASES: Readonly<Record<number, MemoryPhase>> = { 1: 'learning', 2: 'review', 3: 'relearning' }
const STATES: Readonly<Record<MemoryPhase, number>> = { learning: 1, review: 2, relearning: 3 }

function toCard(memory: Memory): SchedulerCard {
  return {
    ...scheduler.newCard({ now: new Date(memory.lastReviewAt) }),
    stability: memory.stability,
    stabilityFast: memory.stabilityFast,
    difficulty: memory.difficulty,
    state: STATES[memory.phase],
    scheduleStatus: memory.phase === 'review' ? 'review' : 'learning',
    dueAt: new Date(memory.dueAt),
    lastReviewAt: new Date(memory.lastReviewAt),
    scheduledDays: memory.scheduledDays,
    learningStep: memory.learningStep,
    reps: memory.reps,
    lapses: memory.lapses,
  } as SchedulerCard
}

function fromCard(card: SchedulerCard, introducedAt: number): Memory {
  const phase = PHASES[card.state]
  if (!phase || !card.dueAt || !card.lastReviewAt) {
    throw new Error(`Unexpected card after review: state ${card.state}`)
  }
  return {
    phase,
    dueAt: card.dueAt.getTime(),
    lastReviewAt: card.lastReviewAt.getTime(),
    introducedAt,
    stability: card.stability,
    stabilityFast: card.stabilityFast,
    difficulty: card.difficulty,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep,
    reps: card.reps,
    lapses: card.lapses,
  }
}

/** Records one answer. `memory` is `undefined` the first time the move is learnt. */
export function review(memory: Memory | undefined, grade: Grade, now: number): Memory {
  const card = memory ? toCard(memory) : scheduler.newCard({ now: new Date(now) })
  const result = scheduler.review({ card, grade: RATINGS[grade], now: new Date(now) })
  return fromCard(result.card, memory?.introducedAt ?? now)
}

export const isDue = (memory: Memory, now: number): boolean => memory.dueAt <= now

export interface Answer {
  correct: boolean
  /** The player asked for a hint before answering. */
  hinted: boolean
  /** Thinking time, from the position appearing to the move being played. */
  ms: number
}

/** Below this, a correct answer counts as instant recall. */
export const EASY_MS = 4_000

/** Grades an answer automatically, so drilling never asks the player to rate themselves. */
export function gradeAnswer({ correct, hinted, ms }: Answer): Grade {
  if (!correct) return 'again'
  if (hinted) return 'hard'
  return ms < EASY_MS ? 'easy' : 'good'
}
