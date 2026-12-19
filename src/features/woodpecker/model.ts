import { matchesThemes } from '@/features/tactics/themeFilter'
import type { Rng } from '@/lib/random'
import type { Schedule } from './schedule'

/**
 * The Woodpecker Method (Smith & Tikkanen): solve one fixed set of puzzles, then solve
 * the same set again in repeated cycles, aiming to halve the time each cycle until
 * the patterns are automatic.
 */

export const DEFAULT_TARGET_CYCLES = 7

/** Where a set's puzzles come from: the bundled Lichess pool, or the owner's own mistakes. */
export const SET_SOURCES = ['pool', 'mistakes'] as const
export type SetSource = (typeof SET_SOURCES)[number]

/** One answer within a cycle. Attempts are index-aligned with `WoodpeckerSet.puzzleIds`. */
export interface Attempt {
  solved: boolean
  ms: number
  /** When it was decided; `null` for attempts recorded before timestamps were kept. */
  at: number | null
}

export interface Cycle {
  startedAt: number
  completedAt: number | null
  attempts: Attempt[]
}

export interface WoodpeckerSet {
  id: string
  name: string
  source: SetSource
  createdAt: number
  ratingRange: [min: number, max: number]
  /** Lichess themes the puzzles were drawn from (any of them); empty means all themes. */
  themes: string[]
  /** Daily goal on chosen weekdays, or `null` to train whenever. */
  schedule: Schedule | null
  targetCycles: number
  /** Fixed order, easiest first; the same order is replayed every cycle. */
  puzzleIds: string[]
  cycles: Cycle[]
}

export interface PoolPuzzleRef {
  id: string
  rating: number
  themes: readonly string[]
}

export interface CreateSetOptions {
  name: string
  size: number
  ratingRange: readonly [min: number, max: number]
  themes?: readonly string[]
  schedule?: Schedule | null
  targetCycles?: number
  source?: SetSource
}

export class InsufficientPuzzlesError extends Error {
  constructor(available: number, requested: number) {
    super(`Only ${available} puzzles match this range; ${requested} requested`)
    this.name = 'InsufficientPuzzlesError'
  }
}

/** Fisher–Yates on a copy. */
function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const a = result[i] as T
    result[i] = result[j] as T
    result[j] = a
  }
  return result
}

const eligible = (
  puzzle: PoolPuzzleRef,
  [min, max]: readonly [number, number],
  themes: readonly string[],
): boolean => puzzle.rating >= min && puzzle.rating <= max && matchesThemes(puzzle.themes, themes)

/** Puzzles in the rating range having any of `themes` (all puzzles when `themes` is empty). */
export function countAvailable(
  pool: readonly PoolPuzzleRef[],
  range: readonly [number, number],
  themes: readonly string[] = [],
): number {
  return pool.reduce((count, puzzle) => (eligible(puzzle, range, themes) ? count + 1 : count), 0)
}

/** Samples a set uniformly from the matching puzzles and orders it easiest first. */
export function createSet(
  pool: readonly PoolPuzzleRef[],
  {
    name,
    size,
    ratingRange,
    themes = [],
    schedule = null,
    targetCycles = DEFAULT_TARGET_CYCLES,
    source = 'pool',
  }: CreateSetOptions,
  deps: { rng: Rng; now: number; id: string },
): WoodpeckerSet {
  const [min, max] = ratingRange
  const candidates = pool.filter((puzzle) => eligible(puzzle, ratingRange, themes))
  if (candidates.length < size) throw new InsufficientPuzzlesError(candidates.length, size)

  const puzzleIds = shuffled(candidates, deps.rng)
    .slice(0, size)
    .toSorted((a, b) => a.rating - b.rating || a.id.localeCompare(b.id))
    .map((puzzle) => puzzle.id)

  return {
    id: deps.id,
    name: name.trim() || 'Woodpecker set',
    source,
    createdAt: deps.now,
    ratingRange: [min, max],
    themes: [...themes],
    schedule: schedule && { perDay: schedule.perDay, days: [...schedule.days] },
    targetCycles,
    puzzleIds,
    cycles: [{ startedAt: deps.now, completedAt: null, attempts: [] }],
  }
}

export const currentCycle = (set: WoodpeckerSet): Cycle | undefined => set.cycles.at(-1)

export const currentCycleIndex = (set: WoodpeckerSet): number => set.cycles.length - 1

export const isCycleComplete = (set: WoodpeckerSet, cycle: Cycle): boolean =>
  cycle.attempts.length >= set.puzzleIds.length

export function isSetComplete(set: WoodpeckerSet): boolean {
  const cycle = currentCycle(set)
  return set.cycles.length >= set.targetCycles && cycle !== undefined && isCycleComplete(set, cycle)
}

/** Puzzles left in the current cycle. */
export function remainingInCycle(set: WoodpeckerSet): number {
  const cycle = currentCycle(set)
  return cycle ? Math.max(0, set.puzzleIds.length - cycle.attempts.length) : 0
}

/** The puzzle to solve next in the current cycle, or `null` when the cycle is done. */
export function nextPuzzleId(set: WoodpeckerSet): string | null {
  const cycle = currentCycle(set)
  if (!cycle || isCycleComplete(set, cycle)) return null
  return set.puzzleIds[cycle.attempts.length] ?? null
}

export function recordAttempt(
  set: WoodpeckerSet,
  attempt: Pick<Attempt, 'solved' | 'ms'>,
  now: number,
): WoodpeckerSet {
  const cycle = currentCycle(set)
  if (!cycle || isCycleComplete(set, cycle)) return set
  const attempts = [
    ...cycle.attempts,
    { solved: attempt.solved, ms: Math.max(0, Math.round(attempt.ms)), at: now },
  ]
  const completedAt = attempts.length >= set.puzzleIds.length ? now : null
  return { ...set, cycles: [...set.cycles.slice(0, -1), { ...cycle, attempts, completedAt }] }
}

export function startNextCycle(set: WoodpeckerSet, now: number): WoodpeckerSet {
  const cycle = currentCycle(set)
  if (!cycle || !isCycleComplete(set, cycle) || set.cycles.length >= set.targetCycles) return set
  return { ...set, cycles: [...set.cycles, { startedAt: now, completedAt: null, attempts: [] }] }
}

export interface CycleStats {
  attempted: number
  solved: number
  /** Integer percentage of attempted puzzles solved, or `null` before the first attempt. */
  accuracy: number | null
  /** Active solving time (sum of per-puzzle times). */
  totalMs: number
  averageMs: number | null
  progress: number
}

export function cycleStats(set: WoodpeckerSet, cycle: Cycle): CycleStats {
  const attempted = cycle.attempts.length
  const solved = cycle.attempts.filter((attempt) => attempt.solved).length
  const totalMs = cycle.attempts.reduce((sum, attempt) => sum + attempt.ms, 0)
  return {
    attempted,
    solved,
    accuracy: attempted === 0 ? null : Math.round((solved / attempted) * 100),
    totalMs,
    averageMs: attempted === 0 ? null : totalMs / attempted,
    progress: set.puzzleIds.length === 0 ? 0 : attempted / set.puzzleIds.length,
  }
}

/** Time goal for a cycle: half the previous completed cycle's active time. `null` for cycle 1. */
export function cycleTargetMs(set: WoodpeckerSet, cycleIndex: number): number | null {
  const previous = set.cycles[cycleIndex - 1]
  if (!previous || previous.completedAt === null) return null
  return cycleStats(set, previous).totalMs / 2
}
