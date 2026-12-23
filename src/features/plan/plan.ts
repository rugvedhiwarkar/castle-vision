import { themeTrainerPath } from '@/features/tactics/themeQuery'
import { themeName } from '@/features/tactics/themeFilter'
import type { Insights } from './insights'
import { setPath } from '@/features/woodpecker/paths'

/**
 * Today's training plan: the daily time budget split between the areas that exist, tilted
 * towards what the owner's games show they need. Pure and deterministic, so the same data
 * always gives the same plan and the coach can explain exactly why.
 */

export const DAILY_MINUTES = [20, 30, 45, 60, 90] as const
export type DailyMinutes = (typeof DAILY_MINUTES)[number]
export const DEFAULT_DAILY_MINUTES: DailyMinutes = 45

/** The areas a player can ask to focus on; none chosen means all of them. */
export const FOCUS_AREAS = ['openings', 'tactics', 'middlegame', 'endgames'] as const
export type FocusArea = (typeof FOCUS_AREAS)[number]

/** Sessions are planned in steps of this many minutes, and never shorter. */
const STEP = 5

export type SessionKind = 'woodpecker' | 'puzzles' | 'storm' | 'openings' | 'blunders' | 'game'

export interface PlanSession {
  kind: SessionKind
  minutes: number
  title: string
  detail: string
  to: string
  /** Why this is in the plan, from the facts; empty for the standing parts of a plan. */
  reason: string
}

export interface PlanInput {
  minutes: number
  insights: Insights
  /** The Woodpecker set being worked through, if any. */
  woodpecker: { id: string; name: string; goal: number | null; doneToday: number } | null
  openings: { learnt: number; due: number; newAvailable: number }
  blunderPuzzles: number
  /** The latest analysed game with mistakes in it, to go through again. */
  gameToReview: { id: string; label: string; path: string } | null
  /** The player's level, from their profile; null until they say. */
  level: number | null
  /** What the player asked to work on; empty for everything. */
  focus: readonly FocusArea[]
}

type Area = 'tactics' | 'openings' | 'blunders' | 'game'

/** Below 1500, tactics decide most games, so they take the largest share. */
const BASE_WEIGHTS: Readonly<Record<Area, number>> = {
  tactics: 0.5,
  openings: 0.2,
  blunders: 0.15,
  game: 0.15,
}

/** From 1500, games are lost to plans and preparation as much as to tactics. */
const STRONGER_WEIGHTS: Readonly<Record<Area, number>> = {
  tactics: 0.35,
  openings: 0.25,
  blunders: 0.15,
  game: 0.25,
}

const STRONGER_FROM = 1500

/** The plan's starting shares for a player at `level`; an unknown level gets the base shares. */
export const weightsFor = (level: number | null): Readonly<Record<Area, number>> =>
  level !== null && level >= STRONGER_FROM ? STRONGER_WEIGHTS : BASE_WEIGHTS

/** A share of mistakes in time trouble from which speed training earns a place. */
const TIME_TROUBLE_SHARE = 0.3
const TIME_TROUBLE_MIN_ERRORS = 3

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

/** Splits `total` minutes by `weights` into steps of {@link STEP}, each at least one step. */
export function allocate(total: number, weights: readonly number[]): number[] {
  if (weights.length === 0) return []
  const steps = Math.max(weights.length, Math.round(total / STEP))
  const sum = weights.reduce((a, b) => a + b, 0) || 1
  const raw = weights.map((weight) => (weight / sum) * steps)
  const result = raw.map((value) => Math.max(1, Math.floor(value)))
  // Hand out what rounding left over to the largest remainders, or take back from the largest share.
  let left = steps - result.reduce((a, b) => a + b, 0)
  const order = raw
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .toSorted((a, b) => b.rest - a.rest)
  for (let i = 0; left > 0; i = (i + 1) % order.length, left -= 1) {
    const index = order[i]?.index ?? 0
    result[index] = (result[index] ?? 0) + 1
  }
  while (left < 0) {
    const largest = result.indexOf(Math.max(...result))
    if ((result[largest] ?? 0) <= 1) break
    result[largest] = (result[largest] ?? 0) - 1
    left += 1
  }
  return result.map((value) => value * STEP)
}

export function buildPlan(input: PlanInput): PlanSession[] {
  const { insights, openings, woodpecker } = input
  const weights = { ...weightsFor(input.level) }
  const reasons: Partial<Record<Area, string>> = {}

  const hasOpenings = openings.learnt > 0 || openings.newAvailable > 0
  if (!hasOpenings) weights.openings = 0
  if (input.blunderPuzzles === 0) weights.blunders = 0
  if (!input.gameToReview) weights.game = 0

  // Asking for openings or tactics but not both tilts the plan towards that one.
  const wantsOpenings = input.focus.includes('openings')
  const wantsTactics = input.focus.includes('tactics')
  if (wantsOpenings && !wantsTactics && hasOpenings) {
    weights.openings += 0.1
    weights.tactics -= 0.1
    reasons.openings = 'You asked to work on your openings.'
  } else if (wantsTactics && !wantsOpenings && weights.openings > 0) {
    weights.tactics += 0.1
    weights.openings -= 0.1
    reasons.tactics = 'You asked to work on tactics.'
  }

  if (insights.weakestPhase === 'opening' && hasOpenings) {
    weights.openings += 0.1
    weights.tactics -= 0.1
    reasons.openings = 'Your games lose the most ground in the opening.'
  } else if (insights.weakestPhase === 'middlegame') {
    reasons.tactics = 'Your games lose the most ground in the middlegame, where tactics decide.'
  } else if (insights.weakestPhase === 'endgame') {
    reasons.tactics =
      'Your games lose the most ground in the endgame: practise the basic endings under Endgames too.'
  }

  const trouble = insights.timeTrouble
  const speed =
    trouble !== null &&
    trouble.errors >= TIME_TROUBLE_MIN_ERRORS &&
    trouble.inTimeTrouble / trouble.errors >= TIME_TROUBLE_SHARE
  const missed = insights.missedThemes[0]

  type Slot = { weight: number; make: (minutes: number) => PlanSession }
  const slots: Slot[] = []

  const tacticsWeight = speed ? weights.tactics - 0.1 : weights.tactics
  if (woodpecker) {
    slots.push({
      weight: tacticsWeight,
      make: (minutes) => ({
        kind: 'woodpecker',
        minutes,
        title: `Woodpecker: ${woodpecker.name}`,
        detail:
          woodpecker.goal === null
            ? 'Solve the set, faster each cycle'
            : `${Math.min(woodpecker.doneToday, woodpecker.goal)}/${woodpecker.goal} puzzles today`,
        to: setPath(woodpecker.id),
        reason: reasons.tactics ?? '',
      }),
    })
  } else {
    slots.push({
      weight: tacticsWeight,
      make: (minutes) => ({
        kind: 'puzzles',
        minutes,
        title: missed ? `Puzzles: ${themeName(missed.theme)}` : 'Puzzles',
        detail: missed ? `The tactic you missed most in your games` : 'Rated puzzles near your level',
        to: missed ? themeTrainerPath({ themes: [missed.theme], match: 'any' }) : '/puzzles',
        reason: [
          missed &&
            `You missed ${plural(missed.count, themeName(missed.theme).toLowerCase())} in your games.`,
          reasons.tactics,
        ]
          .filter(Boolean)
          .join(' '),
      }),
    })
  }
  if (speed && trouble) {
    slots.push({
      weight: 0.1,
      make: (minutes) => ({
        kind: 'storm',
        minutes,
        title: 'Puzzle Storm',
        detail: 'Quick patterns against the clock',
        to: '/puzzles/storm',
        reason: `${trouble.inTimeTrouble} of your ${plural(trouble.errors, 'mistake')} came with little time left.`,
      }),
    })
  }
  if (weights.openings > 0) {
    slots.push({
      weight: weights.openings,
      make: (minutes) => ({
        kind: 'openings',
        minutes,
        title: openings.due > 0 ? 'Opening Review' : 'Learn new opening moves',
        detail:
          openings.due > 0
            ? `${plural(openings.due, 'move')} due`
            : openings.newAvailable > 0
              ? `${plural(openings.newAvailable, 'new move')} available today`
              : 'Done today',
        to: openings.due > 0 ? '/openings/review' : '/courses',
        reason: reasons.openings ?? '',
      }),
    })
  }
  if (weights.blunders > 0) {
    slots.push({
      weight: weights.blunders,
      make: (minutes) => ({
        kind: 'blunders',
        minutes,
        title: 'Blunder Puzzles',
        detail: `${plural(input.blunderPuzzles, 'puzzle')} waiting`,
        to: '/puzzles/mistakes',
        reason: 'Fixing your own mistakes turns them into patterns you know.',
      }),
    })
  }
  const review = input.gameToReview
  if (review && weights.game > 0) {
    slots.push({
      weight: weights.game,
      make: (minutes) => ({
        kind: 'game',
        minutes,
        title: 'Review a game',
        detail: review.label,
        to: review.path,
        reason: 'Go through your mistakes with the engine and the coach.',
      }),
    })
  }

  const minutes = allocate(
    input.minutes,
    slots.map((slot) => slot.weight),
  )
  return slots.map((slot, index) => slot.make(minutes[index] ?? STEP))
}
